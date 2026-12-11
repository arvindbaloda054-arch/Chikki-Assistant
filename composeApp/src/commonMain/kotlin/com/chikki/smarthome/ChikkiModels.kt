package com.chikki.smarthome

import kotlin.math.roundToInt

enum class DeviceId(val wire: String, val label: String) {
    HEATER("heater", "Room Heater"),
    AC("ac", "Split AC"),
    LIGHTS("lights", "Room Lights"),
    FAN("fan", "Ceiling Fan"),
    SPEAKER("speaker", "Smart Speaker"),
    PLUG("plug", "Desk Plug"),
}

enum class AssistantMood(val label: String) {
    IDLE("Standing By"),
    LISTENING("Listening..."),
    THINKING("Thinking..."),
    SPEAKING("Speaking"),
}

enum class LanguageMode(val wire: String, val label: String) {
    HINGLISH("hinglish", "Hinglish"),
    HINDI("hindi", "Hindi"),
    ENGLISH("english", "English"),
}

enum class VoiceGender(val wire: String, val label: String) {
    FEMALE("female", "Female"),
    MALE("male", "Male"),
}

enum class ChikkiEmotion(val wire: String, val label: String) {
    WARM("warm", "Warm"),
    HAPPY("happy", "Happy"),
    CARING("caring", "Caring"),
    EXCITED("excited", "Excited"),
    CALM("calm", "Calm"),
    PLAYFUL("playful", "Playful"),
}

enum class SceneId(val wire: String, val label: String) {
    NONE("none", "Custom"),
    WINTER("winter", "Cozy Winter"),
    FOCUS("focus", "Deep Focus"),
    SLEEP("sleep", "Night Sleep"),
}

enum class AssistantPersonality(val wire: String, val label: String) {
    CARING("caring", "Caring"),
    PLAYFUL("playful", "Playful"),
    CALM("calm", "Calm"),
    FOCUSED("focused", "Focused"),
}

enum class SpeechSpeed(val wire: String, val label: String) {
    SLOW("slow", "Slow"),
    NORMAL("normal", "Normal"),
    FAST("fast", "Fast"),
}

enum class MicSensitivity(val wire: String, val label: String) {
    LOW("low", "Low"),
    BALANCED("balanced", "Balanced"),
    HIGH("high", "High"),
}

enum class ReplyLength(val wire: String, val label: String) {
    SHORT("short", "Short"),
    BALANCED("balanced", "Balanced"),
    DETAILED("detailed", "Detailed"),
}

enum class AccessGateStage {
    CHECKING,
    LOGIN,
    READY,
}

// Token plans exactly as shown in the payment screenshots.
// Wire ids stay monthly/yearly/lifetime/permanent to match server PLAN_CONFIG.
enum class PaymentPlanOption(
    val wire: String,
    val title: String,
    val priceLabel: String,
    val badge: String,
    val tokens: Int,
    val tokensLabel: String,
    val validity: String,
    val features: List<String>,
) {
    MONTHLY(
        "monthly", "Monthly Plan", "₹199", "Popular",
        800, "800 Tokens / Month", "1 Month Validity (1 महीना)",
        listOf("₹199 में 800 टोकन", "1 Month Validity (1 महीना)", "Full AI Voice Assistant & Smart Home"),
    ),
    YEARLY(
        "yearly", "2 Months Plan", "₹1,499", "Best Value",
        2000, "2,000 Tokens / 2 Months", "2 Months Validity (2 महीने)",
        listOf("₹1,499 में 2,000 टोकन", "2 Months Validity (2 महीने)", "Priority Gemini Audio Engine"),
    ),
    LIFETIME(
        "lifetime", "Annual Plan", "₹3,000", "Mega Saver",
        8000, "8,000 Tokens / Year", "1 Year Validity (1 साल)",
        listOf("₹3,000 में 8,000 टोकन", "1 Year Validity (1 साल / 365 दिन)", "Unlimited Assistant Access & Memory"),
    ),
    PERMANENT(
        "permanent", "Permanent Pass", "₹6,000", "VIP Permanent",
        999999, "Unlimited Tokens / Lifetime", "Permanent Lifetime Validity (हमेशा के लिए)",
        listOf("₹6,000 में परमानेंट पास", "Permanent Lifetime Validity (हमेशा)", "Full AI Code Generator & PC Control"),
    ),
}

enum class PaymentMethodOption(val wire: String, val label: String) {
    UPI("upi", "UPI"),
    CARD("card", "Card"),
    NETBANKING("netbanking", "NetBanking"),
}

data class AccessStatusData(
    val paymentCompleted: Boolean = false,
    val amountLabel: String = "₹199 (800 Tokens / 1 Month)",
    val receiptId: String? = null,
    val requiresAccountSetup: Boolean = true,
    val authenticated: Boolean = false,
    val userName: String? = null,
    val userEmail: String? = null,
)

data class AuthResultData(
    val token: String,
    val userName: String,
    val userEmail: String,
)

data class HeaterState(
    val isOn: Boolean = false,
    val level: Int = 2,
    val targetTemp: Int = 25,
    val watts: Int = 1500,
)

data class AcState(
    val isOn: Boolean = false,
    val targetTemp: Int = 23,
    val mode: String = "cool",
    val watts: Int = 1350,
)

data class LightsState(
    val isOn: Boolean = true,
    val brightness: Int = 72,
    val tone: String = "daylight",
    val watts: Int = 36,
)

data class FanState(
    val isOn: Boolean = false,
    val speed: Int = 3,
    val watts: Int = 65,
)

data class SpeakerState(
    val isOn: Boolean = true,
    val volume: Int = 45,
    val track: String = "Ambient Lo-Fi",
    val watts: Int = 18,
)

data class PlugState(
    val isOn: Boolean = true,
    val watts: Int = 42,
)

data class SmartHomeState(
    val heater: HeaterState = HeaterState(),
    val ac: AcState = AcState(),
    val lights: LightsState = LightsState(),
    val fan: FanState = FanState(),
    val speaker: SpeakerState = SpeakerState(),
    val plug: PlugState = PlugState(),
    val roomTemp: Double = 22.0,
    val humidity: Int = 46,
    val totalWatts: Int = 96,
    val activeScene: SceneId = SceneId.NONE,
)

data class DeviceActionRecord(
    val deviceId: String,
    val summary: String,
)

data class ChatMessage(
    val id: String,
    val role: String, // "user" or "chikki"
    val text: String,
    val actions: List<DeviceActionRecord> = emptyList(),
)

data class AssistantSettings(
    val userName: String = "",
    val personality: AssistantPersonality = AssistantPersonality.CARING,
    val speechSpeed: SpeechSpeed = SpeechSpeed.NORMAL,
    val micSensitivity: MicSensitivity = MicSensitivity.BALANCED,
    val replyLength: ReplyLength = ReplyLength.SHORT,
    val emotionalMode: Boolean = true,
    val continuousHandsFree: Boolean = true,
    val customInstructions: String = "",
)

fun SmartHomeState.recalculateTotalWatts(): SmartHomeState {
    var watts = 0
    if (heater.isOn) {
        watts += (heater.watts * (0.55 + heater.level * 0.15)).roundToInt()
    }
    if (ac.isOn) {
        watts += when (ac.mode) {
            "eco" -> 850
            "fan" -> 90
            else -> ac.watts
        }
    }
    if (lights.isOn) {
        watts += maxOf(4, ((lights.watts * lights.brightness) / 100.0).roundToInt())
    }
    if (fan.isOn) {
        watts += 15 + fan.speed * 10
    }
    if (speaker.isOn) {
        watts += maxOf(4, ((speaker.watts * speaker.volume) / 100.0).roundToInt())
    }
    if (plug.isOn) {
        watts += plug.watts
    }
    return copy(totalWatts = watts)
}

fun SmartHomeState.withDeviceToggled(deviceId: DeviceId): SmartHomeState {
    val updated = when (deviceId) {
        DeviceId.HEATER -> copy(
            heater = heater.copy(isOn = !heater.isOn),
            ac = if (!heater.isOn) ac.copy(isOn = false) else ac,
            activeScene = SceneId.NONE,
        )
        DeviceId.AC -> copy(
            ac = ac.copy(isOn = !ac.isOn),
            heater = if (!ac.isOn) heater.copy(isOn = false) else heater,
            activeScene = SceneId.NONE,
        )
        DeviceId.LIGHTS -> copy(
            lights = lights.copy(isOn = !lights.isOn),
            activeScene = SceneId.NONE,
        )
        DeviceId.FAN -> copy(
            fan = fan.copy(isOn = !fan.isOn),
            activeScene = SceneId.NONE,
        )
        DeviceId.SPEAKER -> copy(
            speaker = speaker.copy(isOn = !speaker.isOn),
            activeScene = SceneId.NONE,
        )
        DeviceId.PLUG -> copy(
            plug = plug.copy(isOn = !plug.isOn),
            activeScene = SceneId.NONE,
        )
    }
    return updated.recalculateTotalWatts()
}

fun SmartHomeState.withSceneApplied(scene: SceneId): SmartHomeState {
    val updated = when (scene) {
        SceneId.WINTER -> copy(
            heater = heater.copy(isOn = true, level = 2, targetTemp = 26),
            ac = ac.copy(isOn = false),
            fan = fan.copy(isOn = false),
            lights = lights.copy(isOn = true, brightness = 65, tone = "warm"),
            activeScene = SceneId.WINTER,
        )
        SceneId.FOCUS -> copy(
            lights = lights.copy(isOn = true, brightness = 90, tone = "daylight"),
            plug = plug.copy(isOn = true),
            speaker = speaker.copy(isOn = true, volume = 30),
            activeScene = SceneId.FOCUS,
        )
        SceneId.SLEEP -> copy(
            heater = heater.copy(isOn = false),
            ac = ac.copy(isOn = true, targetTemp = 24, mode = "eco"),
            lights = lights.copy(isOn = true, brightness = 15, tone = "night"),
            fan = fan.copy(isOn = true, speed = 2),
            speaker = speaker.copy(isOn = false),
            activeScene = SceneId.SLEEP,
        )
        SceneId.NONE -> copy(activeScene = SceneId.NONE)
    }
    return updated.recalculateTotalWatts()
}

// Lightweight dependency-free JSON utilities for multiplatform shared code
object ChikkiJson {
    fun escape(value: String): String = buildString(value.length + 8) {
        for (ch in value) {
            when (ch) {
                '\\' -> append("\\\\")
                '"' -> append("\\\"")
                '\n' -> append("\\n")
                '\r' -> append("\\r")
                '\t' -> append("\\t")
                else -> append(ch)
            }
        }
    }

    fun buildChatPayload(
        message: String,
        history: List<ChatMessage>,
        language: LanguageMode,
        voiceGender: VoiceGender,
        settings: AssistantSettings,
    ): String {
        val historyJson = history.takeLast(6).joinToString(",") { msg ->
            """{"role":"${escape(msg.role)}","text":"${escape(msg.text)}"}"""
        }
        return """
            {
              "message": "${escape(message)}",
              "history": [$historyJson],
              "language": "${language.wire}",
              "voiceGender": "${voiceGender.wire}",
              "settings": {
                "userName": "${escape(settings.userName)}",
                "personality": "${settings.personality.wire}",
                "replyLength": "${settings.replyLength.wire}",
                "emotionalMode": ${settings.emotionalMode},
                "customInstructions": "${escape(settings.customInstructions)}"
              }
            }
        """.trimIndent()
    }

    fun buildTtsPayload(
        text: String,
        language: LanguageMode,
        voiceGender: VoiceGender,
        speechSpeed: SpeechSpeed,
        emotion: ChikkiEmotion,
    ): String {
        val voiceName = if (voiceGender == VoiceGender.MALE) "Fenrir" else "Kore"
        return """
            {
              "text": "${escape(text)}",
              "language": "${language.wire}",
              "voiceGender": "${voiceGender.wire}",
              "voiceName": "$voiceName",
              "speechSpeed": "${speechSpeed.wire}",
              "emotion": "${emotion.wire}"
            }
        """.trimIndent()
    }

    fun extractTtsAudioBase64(jsonText: String): String? {
        val root = parseObject(jsonText) ?: return null
        return (root["audioBase64"] as? String)?.takeIf { it.isNotBlank() }
    }

    fun buildSubmitUtrPayload(
        plan: PaymentPlanOption,
        utr: String,
        payerName: String,
        payerEmail: String,
    ): String = """
        {
          "utr": "${escape(utr.trim())}",
          "payerName": "${escape(payerName.trim())}",
          "payerEmail": "${escape(payerEmail.trim())}",
          "planId": "${plan.wire}"
        }
    """.trimIndent()

    fun buildPaymentCompletePayload(
        plan: PaymentPlanOption,
        method: PaymentMethodOption,
        payerEmail: String,
        paymentReference: String,
    ): String = """
        {
          "planId": "${plan.wire}",
          "method": "${method.wire}",
          "payerEmail": "${escape(payerEmail)}",
          "paymentReference": "${escape(paymentReference)}"
        }
    """.trimIndent()

    fun buildAuthPayload(
        name: String?,
        email: String,
        password: String,
    ): String = if (name != null) {
        """
            {
              "name": "${escape(name)}",
              "email": "${escape(email)}",
              "password": "${escape(password)}"
            }
        """.trimIndent()
    } else {
        """
            {
              "email": "${escape(email)}",
              "password": "${escape(password)}"
            }
        """.trimIndent()
    }

    fun parseAccessStatus(jsonText: String): AccessStatusData? {
        val root = parseObject(jsonText) ?: return null
        val paymentObj = asObject(root["payment"])
        val userObj = asObject(root["user"])
        return AccessStatusData(
            paymentCompleted = (root["paymentCompleted"] as? Boolean) ?: false,
            amountLabel = (paymentObj?.get("amountLabel") as? String) ?: "₹199 (800 Tokens / 1 Month)",
            receiptId = paymentObj?.get("receiptId") as? String,
            requiresAccountSetup = (root["requiresAccountSetup"] as? Boolean) ?: true,
            authenticated = (root["authenticated"] as? Boolean) ?: false,
            userName = userObj?.get("name") as? String,
            userEmail = userObj?.get("email") as? String,
        )
    }

    fun parseAuthResponse(jsonText: String): AuthResultData? {
        val root = parseObject(jsonText) ?: return null
        val token = (root["token"] as? String)?.takeIf { it.isNotBlank() } ?: return null
        val userObj = asObject(root["user"])
        val name = (userObj?.get("name") as? String) ?: "Chikki User"
        val email = (userObj?.get("email") as? String) ?: ""
        return AuthResultData(token = token, userName = name, userEmail = email)
    }

    fun extractErrorMessage(raw: String): String {
        val idx = raw.indexOf('{')
        if (idx >= 0) {
            val obj = parseObject(raw.substring(idx))
            val msg = obj?.get("error") as? String
            if (!msg.isNullOrBlank()) return msg
        }
        return raw
    }

    fun parseSmartHomeState(jsonText: String, fallback: SmartHomeState): SmartHomeState {
        val root = parseObject(jsonText) ?: return fallback
        val stateMap = asObject(root["state"]) ?: root
        return SmartHomeState(
            heater = parseHeater(asObject(stateMap["heater"]), fallback.heater),
            ac = parseAc(asObject(stateMap["ac"]), fallback.ac),
            lights = parseLights(asObject(stateMap["lights"]), fallback.lights),
            fan = parseFan(asObject(stateMap["fan"]), fallback.fan),
            speaker = parseSpeaker(asObject(stateMap["speaker"]), fallback.speaker),
            plug = parsePlug(asObject(stateMap["plug"]), fallback.plug),
            roomTemp = asDouble(stateMap["roomTemp"]) ?: fallback.roomTemp,
            humidity = asInt(stateMap["humidity"]) ?: fallback.humidity,
            totalWatts = asInt(stateMap["totalWatts"]) ?: fallback.totalWatts,
            activeScene = SceneId.entries.firstOrNull {
                it.wire == (stateMap["activeScene"] as? String)
            } ?: fallback.activeScene,
        )
    }

    data class ChatApiResult(
        val reply: String,
        val emotion: ChikkiEmotion,
        val actions: List<DeviceActionRecord>,
        val state: SmartHomeState,
    )

    fun parseChatResponse(jsonText: String, currentState: SmartHomeState): ChatApiResult? {
        val root = parseObject(jsonText) ?: return null
        val reply = (root["reply"] as? String)?.trim()?.takeIf { it.isNotEmpty() } ?: return null
        val emotionWire = (root["emotion"] as? String)?.lowercase() ?: "warm"
        val emotion = ChikkiEmotion.entries.firstOrNull { it.wire == emotionWire } ?: ChikkiEmotion.WARM
        val rawActions = root["actions"] as? List<*> ?: emptyList<Any>()
        val actions = rawActions.mapNotNull { item ->
            val obj = asObject(item) ?: return@mapNotNull null
            val deviceId = obj["deviceId"] as? String ?: return@mapNotNull null
            val summary = obj["summary"] as? String ?: return@mapNotNull null
            DeviceActionRecord(deviceId = deviceId, summary = summary)
        }
        val nextState = parseSmartHomeState(jsonText, currentState)
        return ChatApiResult(
            reply = reply,
            emotion = emotion,
            actions = actions,
            state = nextState,
        )
    }

    private fun parseHeater(map: Map<String, Any?>?, f: HeaterState): HeaterState =
        if (map == null) f else HeaterState(
            isOn = (map["isOn"] as? Boolean) ?: f.isOn,
            level = asInt(map["level"]) ?: f.level,
            targetTemp = asInt(map["targetTemp"]) ?: f.targetTemp,
            watts = asInt(map["watts"]) ?: f.watts,
        )

    private fun parseAc(map: Map<String, Any?>?, f: AcState): AcState =
        if (map == null) f else AcState(
            isOn = (map["isOn"] as? Boolean) ?: f.isOn,
            targetTemp = asInt(map["targetTemp"]) ?: f.targetTemp,
            mode = (map["mode"] as? String) ?: f.mode,
            watts = asInt(map["watts"]) ?: f.watts,
        )

    private fun parseLights(map: Map<String, Any?>?, f: LightsState): LightsState =
        if (map == null) f else LightsState(
            isOn = (map["isOn"] as? Boolean) ?: f.isOn,
            brightness = asInt(map["brightness"]) ?: f.brightness,
            tone = (map["tone"] as? String) ?: f.tone,
            watts = asInt(map["watts"]) ?: f.watts,
        )

    private fun parseFan(map: Map<String, Any?>?, f: FanState): FanState =
        if (map == null) f else FanState(
            isOn = (map["isOn"] as? Boolean) ?: f.isOn,
            speed = asInt(map["speed"]) ?: f.speed,
            watts = asInt(map["watts"]) ?: f.watts,
        )

    private fun parseSpeaker(map: Map<String, Any?>?, f: SpeakerState): SpeakerState =
        if (map == null) f else SpeakerState(
            isOn = (map["isOn"] as? Boolean) ?: f.isOn,
            volume = asInt(map["volume"]) ?: f.volume,
            track = (map["track"] as? String) ?: f.track,
            watts = asInt(map["watts"]) ?: f.watts,
        )

    private fun parsePlug(map: Map<String, Any?>?, f: PlugState): PlugState =
        if (map == null) f else PlugState(
            isOn = (map["isOn"] as? Boolean) ?: f.isOn,
            watts = asInt(map["watts"]) ?: f.watts,
        )

    @Suppress("UNCHECKED_CAST")
    private fun asObject(value: Any?): Map<String, Any?>? = value as? Map<String, Any?>

    private fun asInt(value: Any?): Int? = when (value) {
        is Number -> value.toInt()
        else -> null
    }

    private fun asDouble(value: Any?): Double? = when (value) {
        is Number -> value.toDouble()
        else -> null
    }

    private fun parseObject(raw: String): Map<String, Any?>? {
        return try {
            val parser = MiniJsonParser(raw)
            parser.parseValue() as? Map<String, Any?>
        } catch (_: Throwable) {
            null
        }
    }

    private class MiniJsonParser(private val src: String) {
        private var pos = 0

        fun parseValue(): Any? {
            skipWhitespace()
            if (pos >= src.length) return null
            return when (src[pos]) {
                '{' -> parseObjectInternal()
                '[' -> parseArrayInternal()
                '"' -> parseStringInternal()
                't', 'f' -> parseBooleanInternal()
                'n' -> parseNullInternal()
                else -> parseNumberInternal()
            }
        }

        private fun parseObjectInternal(): Map<String, Any?> {
            val map = linkedMapOf<String, Any?>()
            pos++ // '{'
            skipWhitespace()
            if (pos < src.length && src[pos] == '}') {
                pos++
                return map
            }
            while (pos < src.length) {
                skipWhitespace()
                val key = parseStringInternal()
                skipWhitespace()
                if (pos < src.length && src[pos] == ':') pos++
                val value = parseValue()
                map[key] = value
                skipWhitespace()
                if (pos < src.length && src[pos] == ',') {
                    pos++
                } else if (pos < src.length && src[pos] == '}') {
                    pos++
                    break
                } else {
                    break
                }
            }
            return map
        }

        private fun parseArrayInternal(): List<Any?> {
            val list = mutableListOf<Any?>()
            pos++ // '['
            skipWhitespace()
            if (pos < src.length && src[pos] == ']') {
                pos++
                return list
            }
            while (pos < src.length) {
                list.add(parseValue())
                skipWhitespace()
                if (pos < src.length && src[pos] == ',') {
                    pos++
                } else if (pos < src.length && src[pos] == ']') {
                    pos++
                    break
                } else {
                    break
                }
            }
            return list
        }

        private fun parseStringInternal(): String {
            pos++ // '"'
            val sb = StringBuilder()
            while (pos < src.length) {
                val c = src[pos++]
                if (c == '"') break
                if (c == '\\' && pos < src.length) {
                    val esc = src[pos++]
                    when (esc) {
                        '"' -> sb.append('"')
                        '\\' -> sb.append('\\')
                        '/' -> sb.append('/')
                        'b' -> sb.append('\b')
                        'n' -> sb.append('\n')
                        'r' -> sb.append('\r')
                        't' -> sb.append('\t')
                        'u' -> {
                            if (pos + 4 <= src.length) {
                                val hex = src.substring(pos, pos + 4)
                                sb.append(hex.toInt(16).toChar())
                                pos += 4
                            }
                        }
                        else -> sb.append(esc)
                    }
                } else {
                    sb.append(c)
                }
            }
            return sb.toString()
        }

        private fun parseBooleanInternal(): Boolean {
            return if (src.startsWith("true", pos)) {
                pos += 4
                true
            } else {
                pos += 5
                false
            }
        }

        private fun parseNullInternal(): Any? {
            pos += 4
            return null
        }

        private fun parseNumberInternal(): Number {
            val start = pos
            while (pos < src.length && src[pos] in "0123456789.-+eE") {
                pos++
            }
            val token = src.substring(start, pos)
            return if ('.' in token || 'e' in token || 'E' in token) {
                token.toDoubleOrNull() ?: 0.0
            } else {
                token.toLongOrNull() ?: 0L
            }
        }

        private fun skipWhitespace() {
            while (pos < src.length && src[pos].isWhitespace()) {
                pos++
            }
        }
    }
}
