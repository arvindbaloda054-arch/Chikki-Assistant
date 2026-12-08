package com.chikki.smarthome

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.app.role.RoleManager
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.view.ViewGroup
import android.webkit.JavascriptInterface
import android.webkit.PermissionRequest
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.ContextCompat

class MainActivity : ComponentActivity() {

    companion object {
        private const val CHIKKI_WEB_URL = "https://chikki-assistant.fly.dev"
    }

    private var webViewRef: WebView? = null
    private var pendingWebPermissionRequest: PermissionRequest? = null
    private var fileChooserCallback: ValueCallback<Array<Uri>>? = null
    private var useNativeFallback by mutableStateOf(false)

    private val permissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { grants ->
        val pending = pendingWebPermissionRequest
        pendingWebPermissionRequest = null
        if (pending != null) {
            val audioGranted = hasPermission(Manifest.permission.RECORD_AUDIO)
            val cameraGranted = hasPermission(Manifest.permission.CAMERA)
            val allowedResources = pending.resources.filter { res ->
                when (res) {
                    PermissionRequest.RESOURCE_AUDIO_CAPTURE -> audioGranted
                    PermissionRequest.RESOURCE_VIDEO_CAPTURE -> cameraGranted
                    else -> true
                }
            }.toTypedArray()
            if (allowedResources.isNotEmpty()) {
                pending.grant(allowedResources)
            } else {
                pending.deny()
            }
        }
        dispatchBridgeEvent("chikki-native-permissions-updated", getPermissionSummaryJson())
        if (grants.values.any { it }) {
            webViewRef?.evaluateJavascript(
                "window.dispatchEvent(new CustomEvent('chikki-native-permissions-updated'));",
                null
            )
        }
    }

    private val roleRequestLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { _ ->
        dispatchBridgeEvent(
            "chikki-assistant-role-updated",
            """{"isDefaultAssistant":${isDefaultAssistantInternal()}}"""
        )
    }

    private val fileChooserLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        val callback = fileChooserCallback
        fileChooserCallback = null
        if (callback == null) return@registerForActivityResult

        val data = result.data
        val uris: Array<Uri>? = if (result.resultCode == Activity.RESULT_OK && data != null) {
            val clipData = data.clipData
            when {
                clipData != null && clipData.itemCount > 0 -> {
                    Array(clipData.itemCount) { idx -> clipData.getItemAt(idx).uri }
                }
                data.data != null -> arrayOf(data.data!!)
                else -> null
            }
        } else {
            null
        }
        callback.onReceiveValue(uris)
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        enableEdgeToEdge()
        super.onCreate(savedInstanceState)

        onBackPressedDispatcher.addCallback(
            this,
            object : OnBackPressedCallback(true) {
                override fun handleOnBackPressed() {
                    val wv = webViewRef
                    if (!useNativeFallback && wv != null && wv.canGoBack()) {
                        wv.goBack()
                    } else {
                        isEnabled = false
                        onBackPressedDispatcher.onBackPressed()
                    }
                }
            }
        )

        requestMissingRuntimePermissions(includeMedia = false)
        val launchedAsAssistant = isAssistIntent(intent)

        setContent {
            if (useNativeFallback) {
                ChikkiApp(defaultServerUrl = CHIKKI_WEB_URL)
            } else {
                Box(
                    modifier = Modifier
                        .fillMaxSize()
                        .background(Color(0xFF040B16))
                        .safeDrawingPadding()
                ) {
                    AndroidView(
                        modifier = Modifier.fillMaxSize(),
                        factory = { ctx ->
                            WebView(ctx).apply {
                                layoutParams = ViewGroup.LayoutParams(
                                    ViewGroup.LayoutParams.MATCH_PARENT,
                                    ViewGroup.LayoutParams.MATCH_PARENT
                                )
                                settings.apply {
                                    javaScriptEnabled = true
                                    domStorageEnabled = true
                                    databaseEnabled = true
                                    mediaPlaybackRequiresUserGesture = false
                                    allowFileAccess = true
                                    allowContentAccess = true
                                    cacheMode = WebSettings.LOAD_NO_CACHE
                                    mixedContentMode = WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE
                                }
                                addJavascriptInterface(ChikkiAndroidBridge(), "ChikkiAndroid")
                                webViewClient = object : WebViewClient() {
                                    override fun onPageFinished(view: WebView?, url: String?) {
                                        super.onPageFinished(view, url)
                                        if (launchedAsAssistant) {
                                            view?.evaluateJavascript(
                                                "window.dispatchEvent(new CustomEvent('chikki-assist-launch'));",
                                                null
                                            )
                                        }
                                    }

                                    override fun onReceivedError(
                                        view: WebView?,
                                        request: WebResourceRequest?,
                                        error: WebResourceError?
                                    ) {
                                        super.onReceivedError(view, request, error)
                                        if (request?.isForMainFrame == true) {
                                            useNativeFallback = true
                                        }
                                    }
                                }
                                webChromeClient = object : WebChromeClient() {
                                    override fun onPermissionRequest(request: PermissionRequest?) {
                                        if (request == null) return
                                        runOnUiThread {
                                            handleWebPermissionRequest(request)
                                        }
                                    }

                                    override fun onShowFileChooser(
                                        webView: WebView?,
                                        filePathCallback: ValueCallback<Array<Uri>>?,
                                        fileChooserParams: FileChooserParams?
                                    ): Boolean {
                                        fileChooserCallback?.onReceiveValue(null)
                                        fileChooserCallback = filePathCallback
                                        val chooserIntent = runCatching {
                                            fileChooserParams?.createIntent()
                                        }.getOrNull() ?: Intent(Intent.ACTION_GET_CONTENT).apply {
                                            addCategory(Intent.CATEGORY_OPENABLE)
                                            type = "*/*"
                                        }
                                        return runCatching {
                                            fileChooserLauncher.launch(chooserIntent)
                                            true
                                        }.getOrElse {
                                            fileChooserCallback = null
                                            false
                                        }
                                    }
                                }
                                clearCache(true)
                                loadUrl(CHIKKI_WEB_URL)
                                webViewRef = this
                            }
                        }
                    )
                }
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        if (isAssistIntent(intent)) {
            webViewRef?.evaluateJavascript(
                "window.dispatchEvent(new CustomEvent('chikki-assist-launch'));",
                null
            )
        }
    }

    private fun isAssistIntent(intent: Intent?): Boolean {
        if (intent == null) return false
        return intent.action == Intent.ACTION_ASSIST ||
            intent.action == Intent.ACTION_VOICE_COMMAND ||
            intent.getBooleanExtra("is_assist_trigger", false)
    }

    private fun hasPermission(permission: String): Boolean {
        return ContextCompat.checkSelfPermission(this, permission) == PackageManager.PERMISSION_GRANTED
    }

    private fun handleWebPermissionRequest(request: PermissionRequest) {
        val neededAndroidPermissions = mutableListOf<String>()
        if (PermissionRequest.RESOURCE_AUDIO_CAPTURE in request.resources &&
            !hasPermission(Manifest.permission.RECORD_AUDIO)
        ) {
            neededAndroidPermissions.add(Manifest.permission.RECORD_AUDIO)
        }
        if (PermissionRequest.RESOURCE_VIDEO_CAPTURE in request.resources &&
            !hasPermission(Manifest.permission.CAMERA)
        ) {
            neededAndroidPermissions.add(Manifest.permission.CAMERA)
        }

        if (neededAndroidPermissions.isEmpty()) {
            request.grant(request.resources)
        } else {
            pendingWebPermissionRequest?.deny()
            pendingWebPermissionRequest = request
            permissionLauncher.launch(neededAndroidPermissions.toTypedArray())
        }
    }

    private fun requestMissingRuntimePermissions(includeMedia: Boolean) {
        val requested = buildList {
            add(Manifest.permission.RECORD_AUDIO)
            add(Manifest.permission.CAMERA)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                add(Manifest.permission.POST_NOTIFICATIONS)
                if (includeMedia) {
                    add(Manifest.permission.READ_MEDIA_IMAGES)
                    add(Manifest.permission.READ_MEDIA_VIDEO)
                }
            } else if (includeMedia) {
                add(Manifest.permission.READ_EXTERNAL_STORAGE)
            }
        }
        val missing = requested.filter { !hasPermission(it) }
        if (missing.isNotEmpty()) {
            permissionLauncher.launch(missing.toTypedArray())
        }
    }

    private fun isDefaultAssistantInternal(): Boolean {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            val roleManager = getSystemService(RoleManager::class.java)
            if (roleManager != null && roleManager.isRoleAvailable(RoleManager.ROLE_ASSISTANT)) {
                return roleManager.isRoleHeld(RoleManager.ROLE_ASSISTANT)
            }
        }
        val currentAssist = runCatching {
            Settings.Secure.getString(contentResolver, "assistant")
        }.getOrNull().orEmpty()
        return currentAssist.contains(packageName)
    }

    private fun openDefaultAssistantSettingsInternal() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            val roleManager = getSystemService(RoleManager::class.java)
            if (roleManager != null &&
                roleManager.isRoleAvailable(RoleManager.ROLE_ASSISTANT) &&
                !roleManager.isRoleHeld(RoleManager.ROLE_ASSISTANT)
            ) {
                val roleIntent = roleManager.createRequestRoleIntent(RoleManager.ROLE_ASSISTANT)
                roleRequestLauncher.launch(roleIntent)
                return
            }
        }

        val intents = listOf(
            Intent(Settings.ACTION_VOICE_INPUT_SETTINGS),
            Intent(Settings.ACTION_MANAGE_DEFAULT_APPS_SETTINGS),
            Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
                data = Uri.fromParts("package", packageName, null)
            }
        )
        for (candidate in intents) {
            candidate.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            val ok = runCatching {
                startActivity(candidate)
                true
            }.getOrDefault(false)
            if (ok) return
        }
    }

    private fun openAppPermissionsSettingsInternal() {
        val intent = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
            data = Uri.fromParts("package", packageName, null)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        runCatching { startActivity(intent) }
    }

    private fun getPermissionSummaryJson(): String {
        val mic = hasPermission(Manifest.permission.RECORD_AUDIO)
        val cam = hasPermission(Manifest.permission.CAMERA)
        val notif = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            hasPermission(Manifest.permission.POST_NOTIFICATIONS)
        } else {
            true
        }
        val isDef = isDefaultAssistantInternal()
        return """{"microphone":$mic,"camera":$cam,"notifications":$notif,"isDefaultAssistant":$isDef}"""
    }

    private fun dispatchBridgeEvent(eventName: String, detailJson: String) {
        webViewRef?.post {
            webViewRef?.evaluateJavascript(
                "window.dispatchEvent(new CustomEvent('$eventName',{detail:$detailJson}));",
                null
            )
        }
    }

    inner class ChikkiAndroidBridge {
        @JavascriptInterface
        fun isNativeAndroid(): Boolean = true

        @JavascriptInterface
        fun getAppVersion(): String = "1.0.0"

        @JavascriptInterface
        fun getPackageName(): String = this@MainActivity.packageName

        @JavascriptInterface
        fun isDefaultAssistant(): Boolean = isDefaultAssistantInternal()

        @JavascriptInterface
        fun getPermissionSummaryJson(): String = this@MainActivity.getPermissionSummaryJson()

        @JavascriptInterface
        fun requestNativePermissions() {
            runOnUiThread {
                requestMissingRuntimePermissions(includeMedia = true)
            }
        }

        @JavascriptInterface
        fun openDefaultAssistantSettings() {
            runOnUiThread {
                openDefaultAssistantSettingsInternal()
            }
        }

        @JavascriptInterface
        fun openAppPermissionsSettings() {
            runOnUiThread {
                openAppPermissionsSettingsInternal()
            }
        }
    }
}
