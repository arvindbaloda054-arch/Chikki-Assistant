package com.chikki.smarthome

expect fun getPlatformName(): String

expect suspend fun httpRequestJson(
    url: String,
    method: String,
    jsonBody: String? = null,
    bearerToken: String? = null,
): Result<String>

expect suspend fun playWavBase64(base64Audio: String)
