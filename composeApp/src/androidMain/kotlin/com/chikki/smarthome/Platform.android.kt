package com.chikki.smarthome

import android.media.MediaPlayer
import android.util.Base64
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withContext
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import kotlin.coroutines.resume

actual fun getPlatformName(): String = "Android"

actual suspend fun httpRequestJson(
    url: String,
    method: String,
    jsonBody: String?,
    bearerToken: String?,
): Result<String> = withContext(Dispatchers.IO) {
    runCatching {
        val connection = (URL(url).openConnection() as HttpURLConnection).apply {
            requestMethod = method
            connectTimeout = 5000
            readTimeout = 15000
            setRequestProperty("Accept", "application/json")
            if (!bearerToken.isNullOrBlank()) {
                setRequestProperty("Authorization", "Bearer $bearerToken")
            }
            if (jsonBody != null) {
                doOutput = true
                setRequestProperty("Content-Type", "application/json; charset=utf-8")
                outputStream.use { out ->
                    out.write(jsonBody.toByteArray(Charsets.UTF_8))
                }
            }
        }
        try {
            val code = connection.responseCode
            val stream = if (code in 200..299) connection.inputStream else connection.errorStream
            val body = stream?.bufferedReader(Charsets.UTF_8)?.use { it.readText() }.orEmpty()
            if (code !in 200..299) {
                error("HTTP $code: $body")
            }
            body
        } finally {
            connection.disconnect()
        }
    }
}

actual suspend fun playWavBase64(base64Audio: String) {
    val bytes = runCatching { Base64.decode(base64Audio, Base64.DEFAULT) }.getOrNull() ?: return
    val tempFile = withContext(Dispatchers.IO) {
        File.createTempFile("chikki_tts_", ".wav").apply {
            writeBytes(bytes)
        }
    }
    try {
        suspendCancellableCoroutine<Unit> { cont ->
            val player = MediaPlayer()
            cont.invokeOnCancellation {
                runCatching {
                    player.stop()
                    player.release()
                }
            }
            runCatching {
                player.setDataSource(tempFile.absolutePath)
                player.setOnCompletionListener { mp ->
                    runCatching { mp.release() }
                    if (cont.isActive) cont.resume(Unit)
                }
                player.setOnErrorListener { mp, _, _ ->
                    runCatching { mp.release() }
                    if (cont.isActive) cont.resume(Unit)
                    true
                }
                player.setOnPreparedListener { mp ->
                    mp.start()
                }
                player.prepareAsync()
            }.onFailure {
                runCatching { player.release() }
                if (cont.isActive) cont.resume(Unit)
            }
        }
    } finally {
        withContext(Dispatchers.IO) {
            runCatching { tempFile.delete() }
        }
    }
}
