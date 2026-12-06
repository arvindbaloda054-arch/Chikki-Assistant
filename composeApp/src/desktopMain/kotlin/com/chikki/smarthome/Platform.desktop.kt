package com.chikki.smarthome

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withContext
import java.io.ByteArrayInputStream
import java.net.HttpURLConnection
import java.net.URL
import java.util.Base64
import javax.sound.sampled.AudioSystem
import javax.sound.sampled.LineEvent
import kotlin.coroutines.resume

actual fun getPlatformName(): String = "Desktop"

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
    val bytes = runCatching { Base64.getDecoder().decode(base64Audio) }.getOrNull() ?: return
    withContext(Dispatchers.IO) {
        runCatching {
            AudioSystem.getAudioInputStream(ByteArrayInputStream(bytes)).use { audioStream ->
                val clip = AudioSystem.getClip()
                clip.open(audioStream)
                suspendCancellableCoroutine<Unit> { cont ->
                    cont.invokeOnCancellation {
                        runCatching {
                            clip.stop()
                            clip.close()
                        }
                    }
                    clip.addLineListener { event ->
                        if (event.type == LineEvent.Type.STOP || event.type == LineEvent.Type.CLOSE) {
                            runCatching { clip.close() }
                            if (cont.isActive) cont.resume(Unit)
                        }
                    }
                    clip.start()
                }
            }
        }
    }
}
