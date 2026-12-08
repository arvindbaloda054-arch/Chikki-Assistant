package com.chikki.smarthome

import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.service.voice.VoiceInteractionSession
import android.service.voice.VoiceInteractionSessionService

/**
 * Handles the Voice Interaction Session when Chikki Assistant is triggered as the default assistant
 * (e.g., long-press home button, swipe from bottom corner, or power button gesture).
 */
class ChikkiVoiceInteractionSessionService : VoiceInteractionSessionService() {
    override fun onNewSession(args: Bundle?): VoiceInteractionSession {
        return ChikkiVoiceInteractionSession(this)
    }
}

class ChikkiVoiceInteractionSession(context: Context) : VoiceInteractionSession(context) {
    override fun onShow(args: Bundle?, flags: Int) {
        super.onShow(args, flags)
        val launchIntent = Intent(context, MainActivity::class.java).apply {
            action = Intent.ACTION_ASSIST
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP)
            putExtra("is_assist_trigger", true)
        }
        context.startActivity(launchIntent)
        finish()
    }
}
