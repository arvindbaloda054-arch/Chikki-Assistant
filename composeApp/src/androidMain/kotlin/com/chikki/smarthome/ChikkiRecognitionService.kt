package com.chikki.smarthome

import android.content.Intent
import android.speech.RecognitionService

/**
 * Recognition service declared for VoiceInteractionService compliance.
 */
class ChikkiRecognitionService : RecognitionService() {
    override fun onStartListening(recognizerIntent: Intent?, listener: Callback?) {
        // Recognition handling
    }

    override fun onCancel(listener: Callback?) {}

    override fun onStopListening(listener: Callback?) {}
}
