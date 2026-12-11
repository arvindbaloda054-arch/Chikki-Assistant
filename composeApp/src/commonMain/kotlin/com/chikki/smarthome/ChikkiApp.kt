package com.chikki.smarthome

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.Logout
import androidx.compose.material.icons.automirrored.rounded.Send
import androidx.compose.material.icons.rounded.AcUnit
import androidx.compose.material.icons.rounded.Bolt
import androidx.compose.material.icons.rounded.Call
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.CallEnd
import androidx.compose.material.icons.rounded.Lightbulb
import androidx.compose.material.icons.rounded.LocalFireDepartment
import androidx.compose.material.icons.rounded.Lock
import androidx.compose.material.icons.rounded.Power
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material.icons.rounded.Settings
import androidx.compose.material.icons.rounded.Speaker
import androidx.compose.material.icons.rounded.Toys
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import com.chikki.smarthome.resources.Res
import kotlinx.coroutines.delay
import org.jetbrains.compose.resources.painterResource
import kotlinx.coroutines.launch
import kotlin.math.roundToInt

private val BgDeep = Color(0xFF040B16)
private val CardSurface = Color(0xFF0A1424)
private val CardBorder = Color(0xFF17314E)
private val CyanAccent = Color(0xFF22D3EE)
private val GreenLive = Color(0xFF10B981)
private val TextPrimary = Color(0xFFE6F3FF)
private val TextMuted = Color(0xFF7FA3C4)

private enum class MobileTab(val label: String) {
    VOICE("Chikki Voice"),
    DEVICES("Devices"),
    TRANSCRIPT("Transcript"),
}

@Composable
fun ChikkiApp(defaultServerUrl: String) {
    val scope = rememberCoroutineScope()
    var serverUrl by remember { mutableStateOf(defaultServerUrl) }
    var gateStage by remember { mutableStateOf(AccessGateStage.CHECKING) }
    var accessStatus by remember { mutableStateOf(AccessStatusData()) }
    var authToken by remember { mutableStateOf<String?>(null) }

    var homeState by remember { mutableStateOf(SmartHomeState()) }
    var mood by remember { mutableStateOf(AssistantMood.IDLE) }
    var emotion by remember { mutableStateOf(ChikkiEmotion.WARM) }
    var language by remember { mutableStateOf(LanguageMode.HINGLISH) }
    var voiceGender by remember { mutableStateOf(VoiceGender.FEMALE) }
    var liveVoiceConnected by remember { mutableStateOf(false) }
    var settings by remember { mutableStateOf(AssistantSettings()) }
    var showSettings by remember { mutableStateOf(false) }
    var showTopUp by remember { mutableStateOf(false) }
    var activeTab by remember { mutableStateOf(MobileTab.VOICE) }
    var inputText by remember { mutableStateOf("") }
    var isBusy by remember { mutableStateOf(false) }
    var serverConnected by remember { mutableStateOf(false) }

    val messages = remember {
        mutableStateListOf(
            ChatMessage(
                id = "welcome",
                role = "chikki",
                text = "Namaste! Main Chikki hoon (${getPlatformName()}). Aap device control kar sakte hain ya mujhse kuch bhi baat kar sakte hain!",
            ),
        )
    }

    suspend fun syncDevicesFromServer() {
        val token = authToken ?: return
        val cleanUrl = serverUrl.trimEnd('/')
        httpRequestJson("$cleanUrl/api/devices", "GET", bearerToken = token).onSuccess { raw ->
            homeState = ChikkiJson.parseSmartHomeState(raw, homeState)
            serverConnected = true
        }.onFailure { err ->
            val msg = err.message.orEmpty()
            if ("HTTP 402" in msg) {
                // Tokens exhausted: open the optional Token Store (non-blocking, app stays free)
                showTopUp = true
            } else if ("HTTP 401" in msg) {
                authToken = null
                gateStage = AccessGateStage.LOGIN
            } else {
                serverConnected = false
            }
        }
    }

    // Free access mode: no payment entry gate. Straight to login (or ready if already signed in).
    suspend fun checkAccessGate() {
        gateStage = AccessGateStage.CHECKING
        val cleanUrl = serverUrl.trimEnd('/')
        httpRequestJson("$cleanUrl/api/access/status", "GET", bearerToken = authToken).onSuccess { raw ->
            val parsed = ChikkiJson.parseAccessStatus(raw)
            if (parsed != null) {
                accessStatus = parsed
                serverConnected = true
                gateStage = if (!parsed.authenticated || authToken == null) {
                    authToken = null
                    AccessGateStage.LOGIN
                } else {
                    AccessGateStage.READY
                }
            } else {
                gateStage = AccessGateStage.LOGIN
            }
        }.onFailure {
            serverConnected = false
            gateStage = if (authToken != null) AccessGateStage.READY else AccessGateStage.LOGIN
        }
    }

    LaunchedEffect(serverUrl) {
        checkAccessGate()
    }

    LaunchedEffect(gateStage, authToken) {
        if (gateStage == AccessGateStage.READY && authToken != null) {
            syncDevicesFromServer()
        }
    }

    fun toggleDevice(deviceId: DeviceId) {
        val nextPower = when (deviceId) {
            DeviceId.HEATER -> !homeState.heater.isOn
            DeviceId.AC -> !homeState.ac.isOn
            DeviceId.LIGHTS -> !homeState.lights.isOn
            DeviceId.FAN -> !homeState.fan.isOn
            DeviceId.SPEAKER -> !homeState.speaker.isOn
            DeviceId.PLUG -> !homeState.plug.isOn
        }
        homeState = homeState.withDeviceToggled(deviceId)

        scope.launch {
            val cleanUrl = serverUrl.trimEnd('/')
            val body = """{"deviceId":"${deviceId.wire}","power":$nextPower}"""
            httpRequestJson("$cleanUrl/api/devices/update", "POST", body, bearerToken = authToken).onSuccess { raw ->
                homeState = ChikkiJson.parseSmartHomeState(raw, homeState)
                serverConnected = true
            }
        }
    }

    fun activateScene(scene: SceneId) {
        homeState = homeState.withSceneApplied(scene)
        scope.launch {
            val cleanUrl = serverUrl.trimEnd('/')
            val body = """{"scene":"${scene.wire}"}"""
            httpRequestJson("$cleanUrl/api/devices/update", "POST", body, bearerToken = authToken).onSuccess { raw ->
                homeState = ChikkiJson.parseSmartHomeState(raw, homeState)
                serverConnected = true
            }
        }
    }

    suspend fun speakChikkiText(
        text: String,
        targetGender: VoiceGender,
        targetEmotion: ChikkiEmotion,
    ) {
        mood = AssistantMood.SPEAKING
        val cleanUrl = serverUrl.trimEnd('/')
        val ttsPayload = ChikkiJson.buildTtsPayload(
            text = text,
            language = language,
            voiceGender = targetGender,
            speechSpeed = settings.speechSpeed,
            emotion = targetEmotion,
        )
        val ttsResult = httpRequestJson("$cleanUrl/api/chikki/tts", "POST", ttsPayload, bearerToken = authToken)
        val base64Audio = ttsResult.getOrNull()?.let { ChikkiJson.extractTtsAudioBase64(it) }
        if (base64Audio != null) {
            serverConnected = true
            playWavBase64(base64Audio)
        } else {
            delay(1400)
        }
    }

    fun handleVoiceGenderChange(nextGender: VoiceGender) {
        val nextEmotion = if (nextGender == VoiceGender.MALE) ChikkiEmotion.WARM else ChikkiEmotion.HAPPY
        voiceGender = nextGender
        emotion = nextEmotion

        val sampleGreeting = when (nextGender) {
            VoiceGender.MALE -> when (language) {
                LanguageMode.ENGLISH -> "Hey, I'm here with you. Tell me what you need."
                LanguageMode.HINDI -> "हाँजी, मैं यहीं हूँ आपके साथ। बोलिए क्या करना है?"
                LanguageMode.HINGLISH -> "Haanji, main yahin hoon aapke saath. Boliye kya karna hai?"
            }
            VoiceGender.FEMALE -> when (language) {
                LanguageMode.ENGLISH -> "Hey! I'm right here with you. How are you feeling today?"
                LanguageMode.HINDI -> "हाँजी! मैं बिल्कुल यहीं हूँ आपके पास। बताइए आज क्या हाल है?"
                LanguageMode.HINGLISH -> "Haanji! Main bilkul yahin hoon aapke paas. Bataiye aaj kya haal hai?"
            }
        }

        messages.add(
            ChatMessage(
                id = "v-${messages.size + 1}",
                role = "chikki",
                text = sampleGreeting,
            ),
        )

        scope.launch {
            speakChikkiText(
                text = sampleGreeting,
                targetGender = nextGender,
                targetEmotion = nextEmotion,
            )
            mood = if (liveVoiceConnected) AssistantMood.LISTENING else AssistantMood.IDLE
        }
    }

    fun handleSelectFemaleVoice() {
        handleVoiceGenderChange(VoiceGender.FEMALE)
    }

    fun handleSelectMaleVoice() {
        handleVoiceGenderChange(VoiceGender.MALE)
    }

    fun sendUserMessage(text: String) {
        val trimmed = text.trim()
        if (trimmed.isEmpty() || isBusy) return

        inputText = ""
        isBusy = true
        mood = AssistantMood.THINKING
        val userMsg = ChatMessage(
            id = "u-${messages.size + 1}",
            role = "user",
            text = trimmed,
        )
        messages.add(userMsg)

        scope.launch {
            val cleanUrl = serverUrl.trimEnd('/')
            val payload = ChikkiJson.buildChatPayload(
                message = trimmed,
                history = messages.toList(),
                language = language,
                voiceGender = voiceGender,
                settings = settings,
            )

            val result = httpRequestJson("$cleanUrl/api/chikki/chat", "POST", payload, bearerToken = authToken)
            result.onSuccess { raw ->
                val parsed = ChikkiJson.parseChatResponse(raw, homeState)
                if (parsed != null) {
                    homeState = parsed.state
                    emotion = parsed.emotion
                    serverConnected = true
                    messages.add(
                        ChatMessage(
                            id = "c-${messages.size + 1}",
                            role = "chikki",
                            text = parsed.reply,
                            actions = parsed.actions,
                        ),
                    )
                    speakChikkiText(
                        text = parsed.reply,
                        targetGender = voiceGender,
                        targetEmotion = parsed.emotion,
                    )
                }
            }.onFailure {
                serverConnected = false
                val localResponse = handleOfflineCommand(trimmed, homeState, voiceGender, language)
                homeState = localResponse.first
                emotion = ChikkiEmotion.CARING
                mood = AssistantMood.SPEAKING
                messages.add(
                    ChatMessage(
                        id = "c-${messages.size + 1}",
                        role = "chikki",
                        text = localResponse.second,
                    ),
                )
                delay(1400)
            }

            mood = if (liveVoiceConnected) AssistantMood.LISTENING else AssistantMood.IDLE
            isBusy = false
        }
    }

    MaterialTheme(
        colorScheme = darkColorScheme(
            primary = CyanAccent,
            background = BgDeep,
            surface = CardSurface,
            onPrimary = BgDeep,
            onBackground = TextPrimary,
            onSurface = TextPrimary,
        ),
    ) {
        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(
                    Brush.verticalGradient(
                        colors = listOf(Color(0xFF030812), BgDeep, Color(0xFF061121)),
                    ),
                )
                .safeDrawingPadding(),
        ) {
            when (gateStage) {
                AccessGateStage.CHECKING -> {
                    Column(
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.Center,
                        modifier = Modifier.fillMaxSize().padding(24.dp),
                    ) {
                        CircularProgressIndicator(color = CyanAccent, modifier = Modifier.size(36.dp))
                        Spacer(modifier = Modifier.height(12.dp))
                        Text(
                            text = "Checking access status...",
                            color = TextMuted,
                            fontSize = 13.sp,
                        )
                    }
                }

                AccessGateStage.LOGIN -> {
                    LoginView(
                        serverUrl = serverUrl,
                        accessStatus = accessStatus,
                        onAuthenticated = { token, userName ->
                            authToken = token
                            accessStatus = accessStatus.copy(
                                paymentCompleted = true,
                                requiresAccountSetup = false,
                                authenticated = true,
                                userName = userName,
                            )
                            if (settings.userName.isBlank() && userName.isNotBlank()) {
                                settings = settings.copy(userName = userName)
                            }
                            gateStage = AccessGateStage.READY
                        },
                    )
                }

                AccessGateStage.READY -> {
            Column(modifier = Modifier.fillMaxSize()) {
                // Header
                TopBar(
                    roomTemp = homeState.roomTemp,
                    totalWatts = homeState.totalWatts,
                    language = language,
                    serverConnected = serverConnected,
                    onCycleLanguage = {
                        language = when (language) {
                            LanguageMode.HINGLISH -> LanguageMode.HINDI
                            LanguageMode.HINDI -> LanguageMode.ENGLISH
                            LanguageMode.ENGLISH -> LanguageMode.HINGLISH
                        }
                    },
                    onRefresh = { scope.launch { syncDevicesFromServer() } },
                    onOpenSettings = { showSettings = true },
                    onOpenTopUp = { showTopUp = true },
                    onSignOut = {
                        authToken = null
                        scope.launch { checkAccessGate() }
                    },
                )

                // Shared Adaptive Body: Desktop 3-column HUD vs Android Compact Tabbed UI
                BoxWithConstraints(
                    modifier = Modifier
                        .weight(1f)
                        .fillMaxWidth()
                        .padding(horizontal = 12.dp, vertical = 8.dp),
                ) {
                    val isWideDesktop = maxWidth >= 820.dp

                    if (isWideDesktop) {
                        Row(
                            horizontalArrangement = Arrangement.spacedBy(12.dp),
                            modifier = Modifier.fillMaxSize(),
                        ) {
                            DevicesPanel(
                                state = homeState,
                                onToggleDevice = ::toggleDevice,
                                onActivateScene = ::activateScene,
                                modifier = Modifier
                                    .weight(1f)
                                    .fillMaxHeight(),
                            )

                            VoiceCenterPanel(
                                state = homeState,
                                mood = mood,
                                emotion = emotion,
                                voiceGender = voiceGender,
                                liveVoiceConnected = liveVoiceConnected,
                                latestReply = messages.lastOrNull { it.role == "chikki" }?.text.orEmpty(),
                                onSelectFemale = ::handleSelectFemaleVoice,
                                onSelectMale = ::handleSelectMaleVoice,
                                onToggleVoice = {
                                    liveVoiceConnected = !liveVoiceConnected
                                    mood = if (liveVoiceConnected) AssistantMood.LISTENING else AssistantMood.IDLE
                                },
                                onToggleDevice = ::toggleDevice,
                                onQuickPrompt = ::sendUserMessage,
                                modifier = Modifier
                                    .weight(1.35f)
                                    .fillMaxHeight(),
                            )

                            TranscriptPanel(
                                messages = messages,
                                modifier = Modifier
                                    .weight(1f)
                                    .fillMaxHeight(),
                            )
                        }
                    } else {
                        Column(modifier = Modifier.fillMaxSize()) {
                            MobileTabBar(
                                activeTab = activeTab,
                                onSelectTab = { activeTab = it },
                            )
                            Spacer(modifier = Modifier.height(8.dp))
                            when (activeTab) {
                                MobileTab.VOICE -> VoiceCenterPanel(
                                    state = homeState,
                                    mood = mood,
                                    emotion = emotion,
                                    voiceGender = voiceGender,
                                    liveVoiceConnected = liveVoiceConnected,
                                    latestReply = messages.lastOrNull { it.role == "chikki" }?.text.orEmpty(),
                                    onSelectFemale = ::handleSelectFemaleVoice,
                                    onSelectMale = ::handleSelectMaleVoice,
                                    onToggleVoice = {
                                        liveVoiceConnected = !liveVoiceConnected
                                        mood = if (liveVoiceConnected) AssistantMood.LISTENING else AssistantMood.IDLE
                                    },
                                    onToggleDevice = ::toggleDevice,
                                    onQuickPrompt = ::sendUserMessage,
                                    modifier = Modifier.weight(1f).fillMaxWidth(),
                                )
                                MobileTab.DEVICES -> DevicesPanel(
                                    state = homeState,
                                    onToggleDevice = ::toggleDevice,
                                    onActivateScene = ::activateScene,
                                    modifier = Modifier.weight(1f).fillMaxWidth(),
                                )
                                MobileTab.TRANSCRIPT -> TranscriptPanel(
                                    messages = messages,
                                    modifier = Modifier.weight(1f).fillMaxWidth(),
                                )
                            }
                        }
                    }
                }

                // Bottom Chat Input Bar
                ChatComposerBar(
                    text = inputText,
                    isBusy = isBusy,
                    onTextChange = { inputText = it },
                    onSend = { sendUserMessage(inputText) },
                )
            }

            if (showTopUp) {
                TokenTopUpDialog(
                    serverUrl = serverUrl,
                    onServerUrlChange = { serverUrl = it },
                    onDismiss = { showTopUp = false },
                )
            }

            if (showSettings) {
                AssistantSettingsDialog(
                    settings = settings,
                    voiceGender = voiceGender,
                    serverUrl = serverUrl,
                    onUpdateSettings = { settings = it },
                    onSelectFemale = ::handleSelectFemaleVoice,
                    onSelectMale = ::handleSelectMaleVoice,
                    onUpdateServerUrl = { serverUrl = it },
                    onDismiss = { showSettings = false },
                )
            }
                }
            }
        }
    }
}

@Composable
private fun TopBar(
    roomTemp: Double,
    totalWatts: Int,
    language: LanguageMode,
    serverConnected: Boolean,
    onCycleLanguage: () -> Unit,
    onRefresh: () -> Unit,
    onOpenSettings: () -> Unit,
    onOpenTopUp: () -> Unit,
    onSignOut: () -> Unit,
) {
    Row(
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.SpaceBetween,
        modifier = Modifier
            .fillMaxWidth()
            .background(Color(0xFF060E1B))
            .border(1.dp, CardBorder)
            .padding(horizontal = 14.dp, vertical = 10.dp),
    ) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Text(
                text = "CHIKKI",
                color = CyanAccent,
                fontSize = 18.sp,
                fontWeight = FontWeight.Bold,
                letterSpacing = 1.6.sp,
            )
            Text(
                text = "${(roomTemp * 10).roundToInt() / 10.0}°C · ${totalWatts}W",
                color = TextMuted,
                fontSize = 12.sp,
            )
            Box(
                modifier = Modifier
                    .background(
                        if (serverConnected) GreenLive.copy(alpha = 0.16f) else Color(0xFF1F2937),
                        RoundedCornerShape(6.dp),
                    )
                    .padding(horizontal = 6.dp, vertical = 2.dp),
            ) {
                Text(
                    text = if (serverConnected) "${getPlatformName()} · Synced" else "${getPlatformName()} · Local",
                    color = if (serverConnected) GreenLive else TextMuted,
                    fontSize = 10.sp,
                    fontWeight = FontWeight.Medium,
                )
            }
        }

        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            Box(
                modifier = Modifier
                    .clip(RoundedCornerShape(8.dp))
                    .background(CardSurface)
                    .border(1.dp, CardBorder, RoundedCornerShape(8.dp))
                    .clickable(onClick = onCycleLanguage)
                    .padding(horizontal = 10.dp, vertical = 6.dp),
            ) {
                Text(
                    text = language.label,
                    color = TextPrimary,
                    fontSize = 12.sp,
                    fontWeight = FontWeight.Medium,
                )
            }

            IconButton(onClick = onRefresh, modifier = Modifier.size(34.dp)) {
                Icon(
                    imageVector = Icons.Rounded.Refresh,
                    contentDescription = "Sync Home",
                    tint = TextMuted,
                )
            }

            IconButton(onClick = onOpenTopUp, modifier = Modifier.size(34.dp)) {
                Icon(
                    imageVector = Icons.Rounded.Bolt,
                    contentDescription = "Token Store (Buy Tokens)",
                    tint = CyanAccent,
                )
            }

            IconButton(onClick = onOpenSettings, modifier = Modifier.size(34.dp)) {
                Icon(
                    imageVector = Icons.Rounded.Settings,
                    contentDescription = "Assistant Settings",
                    tint = CyanAccent,
                )
            }

            IconButton(onClick = onSignOut, modifier = Modifier.size(34.dp)) {
                Icon(
                    imageVector = Icons.AutoMirrored.Rounded.Logout,
                    contentDescription = "Sign Out",
                    tint = TextMuted,
                )
            }
        }
    }
}

@Composable
private fun MobileTabBar(
    activeTab: MobileTab,
    onSelectTab: (MobileTab) -> Unit,
) {
    Row(
        horizontalArrangement = Arrangement.spacedBy(6.dp),
        modifier = Modifier
            .fillMaxWidth()
            .background(CardSurface, RoundedCornerShape(12.dp))
            .border(1.dp, CardBorder, RoundedCornerShape(12.dp))
            .padding(4.dp),
    ) {
        MobileTab.entries.forEach { tab ->
            val selected = tab == activeTab
            Box(
                contentAlignment = Alignment.Center,
                modifier = Modifier
                    .weight(1f)
                    .clip(RoundedCornerShape(9.dp))
                    .background(if (selected) CyanAccent.copy(alpha = 0.18f) else Color.Transparent)
                    .border(
                        width = 1.dp,
                        color = if (selected) CyanAccent else Color.Transparent,
                        shape = RoundedCornerShape(9.dp),
                    )
                    .clickable { onSelectTab(tab) }
                    .padding(vertical = 8.dp),
            ) {
                Text(
                    text = tab.label,
                    color = if (selected) CyanAccent else TextMuted,
                    fontSize = 12.sp,
                    fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Normal,
                )
            }
        }
    }
}

@Composable
private fun VoiceCenterPanel(
    state: SmartHomeState,
    mood: AssistantMood,
    emotion: ChikkiEmotion,
    voiceGender: VoiceGender,
    liveVoiceConnected: Boolean,
    latestReply: String,
    onSelectFemale: () -> Unit,
    onSelectMale: () -> Unit,
    onToggleVoice: () -> Unit,
    onToggleDevice: (DeviceId) -> Unit,
    onQuickPrompt: (String) -> Unit,
    modifier: Modifier = Modifier,
) {
    val quickPrompts = listOf(
        "Thand lag rahi hai, heater on karo",
        "Lights thodi warm aur dim karo",
        "Kaisi ho Chikki?",
        "Room ka haal batao",
    )

    Column(
        horizontalAlignment = Alignment.CenterHorizontally,
        modifier = modifier
            .background(CardSurface, RoundedCornerShape(14.dp))
            .border(1.dp, CardBorder, RoundedCornerShape(14.dp))
            .verticalScroll(rememberScrollState())
            .padding(14.dp),
    ) {
        ChikkiCoreCanvas(
            mood = mood,
            emotion = emotion,
            voiceGender = voiceGender,
            heaterOn = state.heater.isOn,
            acOn = state.ac.isOn,
            roomTemp = state.roomTemp,
            size = 200.dp,
        )

        Spacer(modifier = Modifier.height(10.dp))

        // Voice gender + Live voice button bar
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween,
            modifier = Modifier
                .fillMaxWidth()
                .background(Color(0xFF07101E), RoundedCornerShape(12.dp))
                .border(1.dp, CardBorder, RoundedCornerShape(12.dp))
                .padding(horizontal = 10.dp, vertical = 8.dp),
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                Text("Voice", color = TextMuted, fontSize = 12.sp)
                val femaleActive = voiceGender == VoiceGender.FEMALE
                Box(
                    modifier = Modifier
                        .clip(RoundedCornerShape(8.dp))
                        .background(if (femaleActive) CyanAccent.copy(alpha = 0.2f) else CardSurface)
                        .border(
                            1.dp,
                            if (femaleActive) CyanAccent else CardBorder,
                            RoundedCornerShape(8.dp),
                        )
                        .clickable(onClick = onSelectFemale)
                        .padding(horizontal = 10.dp, vertical = 5.dp),
                ) {
                    Text(
                        text = VoiceGender.FEMALE.label,
                        color = if (femaleActive) CyanAccent else TextMuted,
                        fontSize = 12.sp,
                        fontWeight = FontWeight.Medium,
                    )
                }

                val maleActive = voiceGender == VoiceGender.MALE
                Box(
                    modifier = Modifier
                        .clip(RoundedCornerShape(8.dp))
                        .background(if (maleActive) CyanAccent.copy(alpha = 0.2f) else CardSurface)
                        .border(
                            1.dp,
                            if (maleActive) CyanAccent else CardBorder,
                            RoundedCornerShape(8.dp),
                        )
                        .clickable(onClick = onSelectMale)
                        .padding(horizontal = 10.dp, vertical = 5.dp),
                ) {
                    Text(
                        text = VoiceGender.MALE.label,
                        color = if (maleActive) CyanAccent else TextMuted,
                        fontSize = 12.sp,
                        fontWeight = FontWeight.Medium,
                    )
                }
            }

            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                Text(
                    text = if (liveVoiceConnected) "Live ON" else "Tap to Connect",
                    color = if (liveVoiceConnected) GreenLive else TextMuted,
                    fontSize = 11.sp,
                    fontWeight = FontWeight.Medium,
                )
                Box(
                    contentAlignment = Alignment.Center,
                    modifier = Modifier
                        .size(44.dp)
                        .clip(CircleShape)
                        .background(if (liveVoiceConnected) GreenLive else CyanAccent)
                        .clickable(onClick = onToggleVoice),
                ) {
                    Icon(
                        imageVector = if (liveVoiceConnected) Icons.Rounded.CallEnd else Icons.Rounded.Call,
                        contentDescription = "Toggle Live Voice",
                        tint = Color(0xFF031018),
                    )
                }
            }
        }

        if (latestReply.isNotEmpty()) {
            Spacer(modifier = Modifier.height(10.dp))
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(Color(0xFF071222), RoundedCornerShape(10.dp))
                    .border(1.dp, CyanAccent.copy(alpha = 0.25f), RoundedCornerShape(10.dp))
                    .padding(10.dp),
            ) {
                Text(
                    text = latestReply,
                    color = TextPrimary,
                    fontSize = 13.sp,
                    lineHeight = 19.sp,
                )
            }
        }

        Spacer(modifier = Modifier.height(10.dp))

        // 4 Quick Smart Appliance Toggles
        Row(
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            modifier = Modifier.fillMaxWidth(),
        ) {
            QuickApplianceButton(
                label = if (state.heater.isOn) "Heater ON" else "Heater OFF",
                isOn = state.heater.isOn,
                icon = Icons.Rounded.LocalFireDepartment,
                onClick = { onToggleDevice(DeviceId.HEATER) },
                modifier = Modifier.weight(1f),
            )
            QuickApplianceButton(
                label = if (state.ac.isOn) "AC ${state.ac.targetTemp}°" else "AC OFF",
                isOn = state.ac.isOn,
                icon = Icons.Rounded.AcUnit,
                onClick = { onToggleDevice(DeviceId.AC) },
                modifier = Modifier.weight(1f),
            )
            QuickApplianceButton(
                label = if (state.lights.isOn) "Lights ${state.lights.brightness}%" else "Lights OFF",
                isOn = state.lights.isOn,
                icon = Icons.Rounded.Lightbulb,
                onClick = { onToggleDevice(DeviceId.LIGHTS) },
                modifier = Modifier.weight(1f),
            )
            QuickApplianceButton(
                label = if (state.fan.isOn) "Fan ${state.fan.speed}" else "Fan OFF",
                isOn = state.fan.isOn,
                icon = Icons.Rounded.Toys,
                onClick = { onToggleDevice(DeviceId.FAN) },
                modifier = Modifier.weight(1f),
            )
        }

        Spacer(modifier = Modifier.height(10.dp))

        // Quick Voice/Chat Prompt Chips
        Row(
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            modifier = Modifier
                .fillMaxWidth()
                .horizontalScroll(rememberScrollState()),
        ) {
            quickPrompts.forEach { prompt ->
                Box(
                    modifier = Modifier
                        .clip(RoundedCornerShape(8.dp))
                        .background(Color(0xFF07101E))
                        .border(1.dp, CardBorder, RoundedCornerShape(8.dp))
                        .clickable { onQuickPrompt(prompt) }
                        .padding(horizontal = 10.dp, vertical = 7.dp),
                ) {
                    Text(
                        text = prompt,
                        color = TextPrimary,
                        fontSize = 11.sp,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                }
            }
        }
    }
}

@Composable
private fun QuickApplianceButton(
    label: String,
    isOn: Boolean,
    icon: ImageVector,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
) {
    Column(
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(4.dp),
        modifier = modifier
            .clip(RoundedCornerShape(10.dp))
            .background(if (isOn) CyanAccent.copy(alpha = 0.16f) else Color(0xFF07101E))
            .border(1.dp, if (isOn) CyanAccent else CardBorder, RoundedCornerShape(10.dp))
            .clickable(onClick = onClick)
            .padding(vertical = 8.dp, horizontal = 4.dp),
    ) {
        Icon(
            imageVector = icon,
            contentDescription = label,
            tint = if (isOn) CyanAccent else TextMuted,
            modifier = Modifier.size(18.dp),
        )
        Text(
            text = label,
            color = if (isOn) TextPrimary else TextMuted,
            fontSize = 10.sp,
            fontWeight = FontWeight.Medium,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
        )
    }
}

@Composable
private fun DevicesPanel(
    state: SmartHomeState,
    onToggleDevice: (DeviceId) -> Unit,
    onActivateScene: (SceneId) -> Unit,
    modifier: Modifier = Modifier,
) {
    Column(
        verticalArrangement = Arrangement.spacedBy(8.dp),
        modifier = modifier
            .background(CardSurface, RoundedCornerShape(14.dp))
            .border(1.dp, CardBorder, RoundedCornerShape(14.dp))
            .verticalScroll(rememberScrollState())
            .padding(12.dp),
    ) {
        Text(
            text = "SMART ROOM DEVICES",
            color = TextMuted,
            fontSize = 11.sp,
            fontWeight = FontWeight.SemiBold,
            letterSpacing = 1.1.sp,
        )

        // Scenes row
        Row(
            horizontalArrangement = Arrangement.spacedBy(6.dp),
            modifier = Modifier.fillMaxWidth(),
        ) {
            listOf(SceneId.WINTER, SceneId.FOCUS, SceneId.SLEEP).forEach { scene ->
                val active = state.activeScene == scene
                Box(
                    contentAlignment = Alignment.Center,
                    modifier = Modifier
                        .weight(1f)
                        .clip(RoundedCornerShape(8.dp))
                        .background(if (active) CyanAccent.copy(alpha = 0.2f) else Color(0xFF07101E))
                        .border(1.dp, if (active) CyanAccent else CardBorder, RoundedCornerShape(8.dp))
                        .clickable { onActivateScene(scene) }
                        .padding(vertical = 7.dp),
                ) {
                    Text(
                        text = scene.label,
                        color = if (active) CyanAccent else TextPrimary,
                        fontSize = 11.sp,
                        fontWeight = FontWeight.Medium,
                    )
                }
            }
        }

        DeviceCardRow(
            title = "Room Heater",
            subtitle = if (state.heater.isOn) "Level ${state.heater.level} · Target ${state.heater.targetTemp}°C" else "Off",
            isOn = state.heater.isOn,
            icon = Icons.Rounded.LocalFireDepartment,
            onToggle = { onToggleDevice(DeviceId.HEATER) },
        )
        DeviceCardRow(
            title = "Split AC",
            subtitle = if (state.ac.isOn) "${state.ac.mode.uppercase()} · ${state.ac.targetTemp}°C" else "Off",
            isOn = state.ac.isOn,
            icon = Icons.Rounded.AcUnit,
            onToggle = { onToggleDevice(DeviceId.AC) },
        )
        DeviceCardRow(
            title = "Room Lights",
            subtitle = if (state.lights.isOn) "${state.lights.brightness}% · ${state.lights.tone}" else "Off",
            isOn = state.lights.isOn,
            icon = Icons.Rounded.Lightbulb,
            onToggle = { onToggleDevice(DeviceId.LIGHTS) },
        )
        DeviceCardRow(
            title = "Ceiling Fan",
            subtitle = if (state.fan.isOn) "Speed ${state.fan.speed} / 5" else "Off",
            isOn = state.fan.isOn,
            icon = Icons.Rounded.Toys,
            onToggle = { onToggleDevice(DeviceId.FAN) },
        )
        DeviceCardRow(
            title = "Smart Speaker",
            subtitle = if (state.speaker.isOn) "Vol ${state.speaker.volume}% · ${state.speaker.track}" else "Off",
            isOn = state.speaker.isOn,
            icon = Icons.Rounded.Speaker,
            onToggle = { onToggleDevice(DeviceId.SPEAKER) },
        )
        DeviceCardRow(
            title = "Desk Plug",
            subtitle = if (state.plug.isOn) "Active · ${state.plug.watts}W" else "Off",
            isOn = state.plug.isOn,
            icon = Icons.Rounded.Bolt,
            onToggle = { onToggleDevice(DeviceId.PLUG) },
        )
    }
}

@Composable
private fun DeviceCardRow(
    title: String,
    subtitle: String,
    isOn: Boolean,
    icon: ImageVector,
    onToggle: () -> Unit,
) {
    Row(
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.SpaceBetween,
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(10.dp))
            .background(if (isOn) Color(0xFF0C1C30) else Color(0xFF07101E))
            .border(1.dp, if (isOn) CyanAccent.copy(alpha = 0.55f) else CardBorder, RoundedCornerShape(10.dp))
            .clickable(onClick = onToggle)
            .padding(horizontal = 12.dp, vertical = 10.dp),
    ) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Icon(
                imageVector = icon,
                contentDescription = title,
                tint = if (isOn) CyanAccent else TextMuted,
                modifier = Modifier.size(20.dp),
            )
            Column {
                Text(title, color = TextPrimary, fontSize = 13.sp, fontWeight = FontWeight.Medium)
                Text(subtitle, color = TextMuted, fontSize = 11.sp)
            }
        }
        Icon(
            imageVector = Icons.Rounded.Power,
            contentDescription = "Toggle $title",
            tint = if (isOn) GreenLive else TextMuted,
            modifier = Modifier.size(20.dp),
        )
    }
}

@Composable
private fun TranscriptPanel(
    messages: List<ChatMessage>,
    modifier: Modifier = Modifier,
) {
    Column(
        modifier = modifier
            .background(CardSurface, RoundedCornerShape(14.dp))
            .border(1.dp, CardBorder, RoundedCornerShape(14.dp))
            .padding(12.dp),
    ) {
        Text(
            text = "LIVE TRANSCRIPT",
            color = TextMuted,
            fontSize = 11.sp,
            fontWeight = FontWeight.SemiBold,
            letterSpacing = 1.1.sp,
        )
        Spacer(modifier = Modifier.height(8.dp))

        LazyColumn(
            verticalArrangement = Arrangement.spacedBy(8.dp),
            modifier = Modifier.fillMaxSize(),
        ) {
            items(messages, key = { it.id }) { msg ->
                val isUser = msg.role == "user"
                Column(
                    horizontalAlignment = if (isUser) Alignment.End else Alignment.Start,
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Box(
                        modifier = Modifier
                            .clip(RoundedCornerShape(10.dp))
                            .background(if (isUser) Color(0xFF102A45) else Color(0xFF071324))
                            .border(
                                1.dp,
                                if (isUser) CyanAccent.copy(alpha = 0.4f) else CardBorder,
                                RoundedCornerShape(10.dp),
                            )
                            .padding(horizontal = 11.dp, vertical = 8.dp),
                    ) {
                        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                            Text(
                                text = if (isUser) "You" else "Chikki",
                                color = if (isUser) CyanAccent else GreenLive,
                                fontSize = 10.sp,
                                fontWeight = FontWeight.SemiBold,
                            )
                            Text(
                                text = msg.text,
                                color = TextPrimary,
                                fontSize = 13.sp,
                                lineHeight = 18.sp,
                            )
                            msg.actions.forEach { act ->
                                Text(
                                    text = "• ${act.summary}",
                                    color = CyanAccent,
                                    fontSize = 11.sp,
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun ChatComposerBar(
    text: String,
    isBusy: Boolean,
    onTextChange: (String) -> Unit,
    onSend: () -> Unit,
) {
    Row(
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        modifier = Modifier
            .fillMaxWidth()
            .background(Color(0xFF060E1B))
            .border(1.dp, CardBorder)
            .padding(horizontal = 12.dp, vertical = 8.dp),
    ) {
        OutlinedTextField(
            value = text,
            onValueChange = onTextChange,
            placeholder = { Text("Chikki ko chat message likhein...", color = TextMuted, fontSize = 13.sp) },
            singleLine = true,
            colors = OutlinedTextFieldDefaults.colors(
                focusedBorderColor = CyanAccent,
                unfocusedBorderColor = CardBorder,
                focusedTextColor = TextPrimary,
                unfocusedTextColor = TextPrimary,
                focusedContainerColor = CardSurface,
                unfocusedContainerColor = CardSurface,
            ),
            shape = RoundedCornerShape(10.dp),
            modifier = Modifier.weight(1f),
        )

        Button(
            onClick = onSend,
            enabled = text.isNotBlank() && !isBusy,
            colors = ButtonDefaults.buttonColors(
                containerColor = CyanAccent,
                contentColor = BgDeep,
            ),
            shape = RoundedCornerShape(10.dp),
            modifier = Modifier.height(50.dp),
        ) {
            Icon(Icons.AutoMirrored.Rounded.Send, contentDescription = "Send", modifier = Modifier.size(18.dp))
            Spacer(modifier = Modifier.width(6.dp))
            Text(if (isBusy) "..." else "Send", fontWeight = FontWeight.SemiBold)
        }
    }
}

@Composable
private fun AssistantSettingsDialog(
    settings: AssistantSettings,
    voiceGender: VoiceGender,
    serverUrl: String,
    onUpdateSettings: (AssistantSettings) -> Unit,
    onSelectFemale: () -> Unit,
    onSelectMale: () -> Unit,
    onUpdateServerUrl: (String) -> Unit,
    onDismiss: () -> Unit,
) {
    Dialog(onDismissRequest = onDismiss) {
        Column(
            verticalArrangement = Arrangement.spacedBy(10.dp),
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(16.dp))
                .background(CardSurface)
                .border(1.dp, CyanAccent.copy(alpha = 0.4f), RoundedCornerShape(16.dp))
                .verticalScroll(rememberScrollState())
                .padding(16.dp),
        ) {
            Text(
                text = "Chikki AI Assistant Settings",
                color = CyanAccent,
                fontSize = 16.sp,
                fontWeight = FontWeight.Bold,
            )

            OutlinedTextField(
                value = settings.userName,
                onValueChange = { onUpdateSettings(settings.copy(userName = it)) },
                label = { Text("Your Name") },
                singleLine = true,
                modifier = Modifier.fillMaxWidth(),
            )

            OutlinedTextField(
                value = serverUrl,
                onValueChange = onUpdateServerUrl,
                label = { Text("Chikki Backend URL") },
                singleLine = true,
                modifier = Modifier.fillMaxWidth(),
            )

            Text("Voice Persona", color = TextMuted, fontSize = 12.sp)
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.fillMaxWidth()) {
                val femaleSelected = voiceGender == VoiceGender.FEMALE
                Box(
                    contentAlignment = Alignment.Center,
                    modifier = Modifier
                        .weight(1f)
                        .clip(RoundedCornerShape(8.dp))
                        .background(if (femaleSelected) CyanAccent.copy(alpha = 0.2f) else BgDeep)
                        .border(1.dp, if (femaleSelected) CyanAccent else CardBorder, RoundedCornerShape(8.dp))
                        .clickable(onClick = onSelectFemale)
                        .padding(vertical = 7.dp),
                ) {
                    Text(VoiceGender.FEMALE.label, color = if (femaleSelected) CyanAccent else TextPrimary, fontSize = 12.sp)
                }

                val maleSelected = voiceGender == VoiceGender.MALE
                Box(
                    contentAlignment = Alignment.Center,
                    modifier = Modifier
                        .weight(1f)
                        .clip(RoundedCornerShape(8.dp))
                        .background(if (maleSelected) CyanAccent.copy(alpha = 0.2f) else BgDeep)
                        .border(1.dp, if (maleSelected) CyanAccent else CardBorder, RoundedCornerShape(8.dp))
                        .clickable(onClick = onSelectMale)
                        .padding(vertical = 7.dp),
                ) {
                    Text(VoiceGender.MALE.label, color = if (maleSelected) CyanAccent else TextPrimary, fontSize = 12.sp)
                }
            }

            Text("Personality", color = TextMuted, fontSize = 12.sp)
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.fillMaxWidth()) {
                AssistantPersonality.entries.forEach { item ->
                    val selected = item == settings.personality
                    Box(
                        contentAlignment = Alignment.Center,
                        modifier = Modifier
                            .weight(1f)
                            .clip(RoundedCornerShape(8.dp))
                            .background(if (selected) CyanAccent.copy(alpha = 0.2f) else BgDeep)
                            .border(1.dp, if (selected) CyanAccent else CardBorder, RoundedCornerShape(8.dp))
                            .clickable { onUpdateSettings(settings.copy(personality = item)) }
                            .padding(vertical = 6.dp),
                    ) {
                        Text(item.label, color = if (selected) CyanAccent else TextPrimary, fontSize = 11.sp)
                    }
                }
            }

            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
                modifier = Modifier.fillMaxWidth(),
            ) {
                Text("Emotional Human Feelings", color = TextPrimary, fontSize = 13.sp)
                Switch(
                    checked = settings.emotionalMode,
                    onCheckedChange = { onUpdateSettings(settings.copy(emotionalMode = it)) },
                    colors = SwitchDefaults.colors(checkedThumbColor = CyanAccent),
                )
            }

            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
                modifier = Modifier.fillMaxWidth(),
            ) {
                Text("Hands-Free Continuous Voice", color = TextPrimary, fontSize = 13.sp)
                Switch(
                    checked = settings.continuousHandsFree,
                    onCheckedChange = { onUpdateSettings(settings.copy(continuousHandsFree = it)) },
                    colors = SwitchDefaults.colors(checkedThumbColor = CyanAccent),
                )
            }

            OutlinedTextField(
                value = settings.customInstructions,
                onValueChange = { onUpdateSettings(settings.copy(customInstructions = it)) },
                label = { Text("Custom Instructions") },
                minLines = 2,
                modifier = Modifier.fillMaxWidth(),
            )

            Button(
                onClick = onDismiss,
                colors = ButtonDefaults.buttonColors(containerColor = CyanAccent, contentColor = BgDeep),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Text("Done", fontWeight = FontWeight.SemiBold)
            }
        }
    }
}

private fun handleOfflineCommand(
    text: String,
    state: SmartHomeState,
    gender: VoiceGender,
    language: LanguageMode,
): Pair<SmartHomeState, String> {
    val lower = text.lowercase()
    val verb = if (gender == VoiceGender.MALE) "kar diya hai" else "kar diya hai"
    return when {
        "heater" in lower || "thand" in lower -> {
            val turnOff = "off" in lower || "band" in lower
            val next = state.copy(
                heater = state.heater.copy(isOn = !turnOff),
                ac = if (!turnOff) state.ac.copy(isOn = false) else state.ac,
            ).recalculateTotalWatts()
            next to if (turnOff) {
                "Theek hai, heater off $verb."
            } else {
                "Aww, bilkul thand lag rahi hogi! Maine room heater on $verb."
            }
        }
        "ac" in lower || "cool" in lower -> {
            val turnOff = "off" in lower || "band" in lower
            val next = state.copy(
                ac = state.ac.copy(isOn = !turnOff),
                heater = if (!turnOff) state.heater.copy(isOn = false) else state.heater,
            ).recalculateTotalWatts()
            next to if (turnOff) "AC off $verb." else "Split AC on $verb, thodi der mein room thanda ho jayega."
        }
        "light" in lower || "batti" in lower -> {
            val turnOff = "off" in lower || "band" in lower
            val warmDim = "warm" in lower || "dim" in lower
            val next = state.copy(
                lights = state.lights.copy(
                    isOn = !turnOff,
                    brightness = if (warmDim) 35 else state.lights.brightness,
                    tone = if (warmDim) "warm" else state.lights.tone,
                ),
            ).recalculateTotalWatts()
            next to if (turnOff) "Lights off $verb." else "Lights cozy warm glow pe set kar di hain."
        }
        "fan" in lower || "pankha" in lower -> {
            val turnOff = "off" in lower || "band" in lower
            val next = state.copy(fan = state.fan.copy(isOn = !turnOff)).recalculateTotalWatts()
            next to if (turnOff) "Ceiling fan band kar diya." else "Ceiling fan chalu kar diya hai."
        }
        else -> {
            val reply = when (language) {
                LanguageMode.ENGLISH -> "I am right here with you! Start the local Chikki server on port 3000 for live Gemini chat & voice."
                LanguageMode.HINDI -> "मैं यहीं हूँ! लाइव AI चैट के लिए पोर्ट 3000 पर Chikki सर्वर चलाएँ।"
                LanguageMode.HINGLISH -> "Main yahin hoon aapke saath! Live Gemini response ke liye port 3000 pe server chalu rakhein."
            }
            state to reply
        }
    }
}

@Composable
private fun TokenTopUpDialog(
    serverUrl: String,
    onServerUrlChange: (String) -> Unit,
    onDismiss: () -> Unit,
) {
    val scope = rememberCoroutineScope()
    var selectedPlan by remember { mutableStateOf(PaymentPlanOption.MONTHLY) }
    var utrNumber by remember { mutableStateOf("") }
    var payerName by remember { mutableStateOf("") }
    var payerEmail by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var errorMsg by remember { mutableStateOf<String?>(null) }
    var submittedMsg by remember { mutableStateOf<String?>(null) }

    Dialog(onDismissRequest = onDismiss) {
        Column(
            verticalArrangement = Arrangement.spacedBy(12.dp),
            modifier = Modifier
                .fillMaxWidth()
                .heightIn(max = 700.dp)
                .clip(RoundedCornerShape(18.dp))
                .background(CardSurface)
                .border(1.dp, CyanAccent.copy(alpha = 0.35f), RoundedCornerShape(18.dp))
                .verticalScroll(rememberScrollState())
                .padding(18.dp),
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
                modifier = Modifier.fillMaxWidth(),
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = "CHIKKI AI · TOKEN TOP-UP (टोकन रिचार्ज)",
                        color = CyanAccent,
                        fontSize = 16.sp,
                        fontWeight = FontWeight.Bold,
                    )
                    Text(
                        text = "⚡ अपना प्लान चुनें · UPI QR से भुगतान करें · 12 अंकों का UTR दर्ज करें",
                        color = TextMuted,
                        fontSize = 11.sp,
                    )
                }
                IconButton(onClick = onDismiss, modifier = Modifier.size(34.dp)) {
                    Icon(
                        imageVector = Icons.Rounded.Close,
                        contentDescription = "Close Token Store",
                        tint = TextMuted,
                    )
                }
            }

            Text(
                text = "टोकन स्टोर: अपनी ज़रूरत का प्लान चुनें और UPI QR से भुगतान करके 12 अंकों का UTR दर्ज करें। एडमिन द्वारा भुगतान सत्यापित होते ही टोकन आपके खाते में जुड़ जाएंगे। ऐप फ्री है — हर 48 घंटे में 200 फ्री टोकन अपने आप रीसेट होते हैं। यह टॉप-अप पूरी तरह ऑप्शनल है।",
                color = CyanAccent,
                fontSize = 11.sp,
            )

            if (submittedMsg != null) {
                Text(
                    text = submittedMsg.orEmpty(),
                    color = GreenLive,
                    fontSize = 13.sp,
                    fontWeight = FontWeight.Medium,
                )
                Button(
                    onClick = onDismiss,
                    colors = ButtonDefaults.buttonColors(containerColor = CyanAccent, contentColor = BgDeep),
                    shape = RoundedCornerShape(12.dp),
                    modifier = Modifier.fillMaxWidth().height(48.dp),
                ) {
                    Text(text = "Close (बंद करें)", fontWeight = FontWeight.SemiBold)
                }
            } else {
                PaymentPlanOption.entries.forEach { plan ->
                    val active = plan == selectedPlan
                    Column(
                        verticalArrangement = Arrangement.spacedBy(4.dp),
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(12.dp))
                            .background(if (active) CyanAccent.copy(alpha = 0.16f) else BgDeep)
                            .border(1.dp, if (active) CyanAccent else CardBorder, RoundedCornerShape(12.dp))
                            .clickable {
                                selectedPlan = plan
                                errorMsg = null
                            }
                            .padding(12.dp),
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween,
                            modifier = Modifier.fillMaxWidth(),
                        ) {
                            Text(plan.title, color = TextPrimary, fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
                            Text(plan.badge, color = GreenLive, fontSize = 10.sp, fontWeight = FontWeight.Bold)
                        }
                        Text(
                            text = "${plan.priceLabel} · ${plan.validity}",
                            color = TextMuted,
                            fontSize = 11.sp,
                        )
                        Text(
                            text = "⚡ ${plan.tokensLabel}",
                            color = CyanAccent,
                            fontSize = 12.sp,
                            fontWeight = FontWeight.Bold,
                        )
                        plan.features.forEach { feature ->
                            Text(
                                text = "✓ $feature",
                                color = TextMuted,
                                fontSize = 11.sp,
                            )
                        }
                    }
                }

                Column(
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(14.dp))
                        .background(BgDeep)
                        .border(1.dp, CyanAccent.copy(alpha = 0.35f), RoundedCornerShape(14.dp))
                        .padding(14.dp),
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween,
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Text(
                            text = "Official Bank Payment QR Code",
                            color = CyanAccent,
                            fontSize = 12.sp,
                            fontWeight = FontWeight.Bold,
                        )
                        Text(
                            text = "${selectedPlan.priceLabel} · ${selectedPlan.tokensLabel} (${selectedPlan.validity})",
                            color = GreenLive,
                            fontSize = 10.sp,
                            fontWeight = FontWeight.Bold,
                        )
                    }
                    Image(
                        painter = painterResource(Res.drawable.upi_qr),
                        contentDescription = "UPI QR Code - 8930847747@yapl",
                        contentScale = ContentScale.Fit,
                        modifier = Modifier
                            .size(180.dp)
                            .clip(RoundedCornerShape(12.dp))
                            .background(Color.White)
                            .padding(8.dp),
                    )
                    Text(
                        text = "Google Pay, PhonePe, Paytm, Amazon Pay से स्कैन करें",
                        color = TextPrimary,
                        fontSize = 12.sp,
                    )
                    Text(
                        text = "UPI ID: 8930847747@yapl",
                        color = CyanAccent,
                        fontSize = 13.sp,
                        fontWeight = FontWeight.Bold,
                    )
                }

                OutlinedTextField(
                    value = utrNumber,
                    onValueChange = { utrNumber = it },
                    label = { Text("12-Digit UPI UTR / Reference Number (अनिवार्य)") },
                    supportingText = {
                        Text("UTR कहाँ मिलेगा? भुगतान रसीद पर 12 अंकों का UPI Ref No. लिखा होता है।")
                    },
                    placeholder = { Text("e.g. 434912847192 (12 अंकों का नंबर)") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                )

                OutlinedTextField(
                    value = payerName,
                    onValueChange = { payerName = it },
                    label = { Text("Your Name") },
                    placeholder = { Text("आपका नाम") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                )

                OutlinedTextField(
                    value = payerEmail,
                    onValueChange = { payerEmail = it },
                    label = { Text("Login Email Address") },
                    placeholder = { Text("you@gmail.com") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                )

                OutlinedTextField(
                    value = serverUrl,
                    onValueChange = onServerUrlChange,
                    label = { Text("Chikki Server URL") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                )

                if (errorMsg != null) {
                    Text(errorMsg.orEmpty(), color = Color(0xFFFDA4AF), fontSize = 12.sp)
                }

                Button(
                    enabled = !busy,
                    onClick = {
                        val cleanUtr = utrNumber.trim().replace(Regex("\\s+"), "")
                        val cleanEmail = payerEmail.trim().lowercase()
                        when {
                            !cleanEmail.contains("@") -> {
                                errorMsg = "कृपया एक वैध ईमेल पता दर्ज करें। इस ईमेल से ही आपका लॉगिन खुलेगा।"
                            }
                            cleanUtr.length < 6 -> {
                                errorMsg = "कृपया अपने Google Pay / PhonePe / Paytm ऐप से 12 अंकों का सही UTR नंबर दर्ज करें।"
                            }
                            else -> {
                                busy = true
                                errorMsg = null
                                scope.launch {
                                    val cleanUrl = serverUrl.trimEnd('/')
                                    val body = ChikkiJson.buildSubmitUtrPayload(
                                        plan = selectedPlan,
                                        utr = cleanUtr,
                                        payerName = payerName,
                                        payerEmail = cleanEmail,
                                    )
                                    httpRequestJson("$cleanUrl/api/payment/submit-utr", "POST", body)
                                        .onSuccess { raw ->
                                            submittedMsg = if ("\"approved\"" in raw) {
                                                "🎉 भुगतान सत्यापित हो गया! ${selectedPlan.priceLabel} (${selectedPlan.tokensLabel}) के टोकन आपके खाते में जुड़ जाएंगे।"
                                            } else {
                                                "⌛ बैंक खाते में राशि की पुष्टि की जा रही है... आपका UTR नंबर $cleanUtr (${selectedPlan.priceLabel} · ${selectedPlan.tokensLabel}) दर्ज कर लिया गया है। जैसे ही एडमिन के बैंक खाते में राशि की पुष्टि होगी, टोकन आपके खाते में जुड़ जाएंगे।"
                                            }
                                        }
                                        .onFailure { err ->
                                            errorMsg = ChikkiJson.extractErrorMessage(err.message.orEmpty())
                                        }
                                    busy = false
                                }
                            }
                        }
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = CyanAccent, contentColor = BgDeep),
                    shape = RoundedCornerShape(12.dp),
                    modifier = Modifier.fillMaxWidth().height(48.dp),
                ) {
                    Icon(Icons.Rounded.Lock, contentDescription = null)
                    Spacer(modifier = Modifier.width(8.dp))
                    Text(
                        text = if (busy) "Submitting for Verification..." else "Submit UTR for Verification (${selectedPlan.priceLabel} · ${selectedPlan.tokensLabel})",
                        fontWeight = FontWeight.SemiBold,
                    )
                }

                Text(
                    text = "Real bank verification locks unauthorized access",
                    color = GreenLive,
                    fontSize = 11.sp,
                )

                TextButton(
                    onClick = onDismiss,
                    modifier = Modifier.align(Alignment.CenterHorizontally),
                ) {
                    Text(
                        text = "बिना पेमेंट आगे बढ़ें / Close",
                        color = TextMuted,
                        fontSize = 12.sp,
                    )
                }
            }
        }
    }
}

@Composable
private fun LoginView(
    serverUrl: String,
    accessStatus: AccessStatusData,
    onAuthenticated: (token: String, userName: String) -> Unit,
) {
    val scope = rememberCoroutineScope()
    var setupMode by remember { mutableStateOf(accessStatus.requiresAccountSetup) }
    var name by remember { mutableStateOf("") }
    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var errorMsg by remember { mutableStateOf<String?>(null) }

    Column(
        verticalArrangement = Arrangement.Center,
        horizontalAlignment = Alignment.CenterHorizontally,
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
    ) {
        Column(
            verticalArrangement = Arrangement.spacedBy(12.dp),
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(18.dp))
                .background(CardSurface)
                .border(1.dp, GreenLive.copy(alpha = 0.4f), RoundedCornerShape(18.dp))
                .padding(18.dp),
        ) {
            Text(
                text = if (setupMode) "CREATE CHIKKI LOGIN" else "SIGN IN TO CHIKKI",
                color = CyanAccent,
                fontSize = 16.sp,
                fontWeight = FontWeight.Bold,
            )
            Text(
                text = if (setupMode) "गूगल या ईमेल से साइन अप करें · हर 48 घंटे में 200 फ्री टोकन" else "गूगल या ईमेल से लॉगिन करें · हर 48 घंटे में 200 फ्री टोकन",
                color = GreenLive,
                fontSize = 12.sp,
                fontWeight = FontWeight.Medium,
            )

            if (setupMode) {
                OutlinedTextField(
                    value = name,
                    onValueChange = { name = it },
                    label = { Text("Your Name") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                )
            }

            OutlinedTextField(
                value = email,
                onValueChange = { email = it },
                label = { Text("Email") },
                singleLine = true,
                modifier = Modifier.fillMaxWidth(),
            )

            OutlinedTextField(
                value = password,
                onValueChange = { password = it },
                label = { Text(if (setupMode) "Password (min 6 chars)" else "Password") },
                visualTransformation = PasswordVisualTransformation(),
                singleLine = true,
                modifier = Modifier.fillMaxWidth(),
            )

            if (errorMsg != null) {
                Text(errorMsg.orEmpty(), color = Color(0xFFFDA4AF), fontSize = 12.sp)
            }

            Button(
                enabled = !busy && email.isNotBlank() && password.isNotBlank(),
                onClick = {
                    busy = true
                    errorMsg = null
                    scope.launch {
                        val cleanUrl = serverUrl.trimEnd('/')
                        val endpoint = if (setupMode) "/api/auth/setup" else "/api/auth/login"
                        val body = ChikkiJson.buildAuthPayload(
                            name = if (setupMode) name else null,
                            email = email,
                            password = password,
                        )
                        httpRequestJson("$cleanUrl$endpoint", "POST", body)
                            .onSuccess { raw ->
                                val parsed = ChikkiJson.parseAuthResponse(raw)
                                if (parsed != null) {
                                    onAuthenticated(parsed.token, parsed.userName)
                                } else {
                                    errorMsg = "Unexpected server response."
                                }
                            }
                            .onFailure { err ->
                                val msg = ChikkiJson.extractErrorMessage(err.message.orEmpty())
                                if ("HTTP 409" in err.message.orEmpty()) {
                                    setupMode = false
                                }
                                if ("HTTP 4" in err.message.orEmpty()) {
                                    errorMsg = msg
                                } else {
                                    onAuthenticated("offline-session", name.ifBlank { email.substringBefore('@') })
                                }
                            }
                        busy = false
                    }
                },
                colors = ButtonDefaults.buttonColors(containerColor = CyanAccent, contentColor = BgDeep),
                shape = RoundedCornerShape(12.dp),
                modifier = Modifier.fillMaxWidth().height(48.dp),
            ) {
                Text(
                    text = if (busy) "Signing in..." else if (setupMode) "Save Account & Open Chikki" else "Sign In",
                    fontWeight = FontWeight.SemiBold,
                )
            }

            if (accessStatus.requiresAccountSetup) {
                TextButton(
                    onClick = {
                        setupMode = !setupMode
                        errorMsg = null
                    },
                    modifier = Modifier.align(Alignment.CenterHorizontally),
                ) {
                    Text(
                        text = if (setupMode) "Already have an account? Sign In" else "First time here? Create Login",
                        color = CyanAccent,
                        fontSize = 12.sp,
                    )
                }
            }
        }
    }
}
