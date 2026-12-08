package com.chikki.smarthome

import android.content.Intent
import android.os.Bundle
import android.speech.RecognitionService
import android.speech.SpeechRecognizer

/**
 * Recognition service declared for Android VoiceInteractionService / Default Assistant compliance.
 */
class ChikkiRecognitionService : RecognitionService() {
    override fun onStartListening(recognizerIntent: Intent?, listener: Callback?) {
        try {
            listener?.readyForSpeech(Bundle())
            listener?.beginningOfSpeech()
        } catch (_: Throwable) {
            try {
                listener?.error(SpeechRecognizer.ERROR_CLIENT)
            } catch (_: Throwable) {
                // Ignore
            }
        }
    }

    override fun onCancel(listener: Callback?) {
        // Recognition cancelled cleanly
    }

    override fun onStopListening(listener: Callback?) {
        try {
            listener?.endOfSpeech()
        } catch (_: Throwable) {
            // Ignore
        }
    }
}
