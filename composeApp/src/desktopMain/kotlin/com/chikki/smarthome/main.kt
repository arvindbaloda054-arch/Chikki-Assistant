package com.chikki.smarthome

import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Window
import androidx.compose.ui.window.application
import androidx.compose.ui.window.rememberWindowState

fun main() = application {
    Window(
        onCloseRequest = ::exitApplication,
        title = "CHIKKI · Smart Home Assistant",
        state = rememberWindowState(width = 1200.dp, height = 780.dp),
    ) {
        ChikkiApp(defaultServerUrl = "http://localhost:3000")
    }
}
