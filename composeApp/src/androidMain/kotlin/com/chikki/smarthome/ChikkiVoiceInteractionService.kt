package com.chikki.smarthome

import android.service.voice.VoiceInteractionService

/**
 * Service that registers Chikki as an official Android Default Digital Assistant
 * in Android Settings -> Apps -> Default Apps -> Digital assistant app.
 */
class ChikkiVoiceInteractionService : VoiceInteractionService() {
    override fun onReady() {
        super.onReady()
    }
}
