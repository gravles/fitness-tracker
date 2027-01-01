package com.nathandavie.fitnesstracker.quicklog

import android.content.Intent
import android.os.Bundle
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.platform.LocalContext

class Speech(val partial: String, val level: Float, val stop: () -> Unit)

/** Live speech recognition for as long as it is on screen. Exactly one of the callbacks fires, once. */
@Composable
fun rememberSpeech(onHeard: (String) -> Unit, onProblem: (String) -> Unit): Speech {
    val context = LocalContext.current
    var partial by remember { mutableStateOf("") }
    var level by remember { mutableFloatStateOf(0f) }
    var recognizer by remember { mutableStateOf<SpeechRecognizer?>(null) }
    val heard by rememberUpdatedState(onHeard)
    val problem by rememberUpdatedState(onProblem)

    DisposableEffect(Unit) {
        var finished = false
        fun finish(report: () -> Unit) { if (!finished) { finished = true; report() } }

        if (!SpeechRecognizer.isRecognitionAvailable(context)) {
            finish { problem("Voice input isn't available on this phone. You can type instead.") }
            return@DisposableEffect onDispose { }
        }
        val speech = SpeechRecognizer.createSpeechRecognizer(context)
        speech.setRecognitionListener(object : RecognitionListener {
            override fun onPartialResults(results: Bundle?) { results.best()?.let { partial = it } }
            override fun onResults(results: Bundle?) = finish {
                val text = results.best() ?: partial
                if (text.isBlank()) problem("Didn't catch that.") else heard(text)
            }
            override fun onError(error: Int) = finish {
                when {
                    // Some phones report an error after already hearing the words
                    partial.isNotBlank() && error != SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS -> heard(partial)
                    error == SpeechRecognizer.ERROR_NETWORK || error == SpeechRecognizer.ERROR_NETWORK_TIMEOUT -> problem("Voice needs a connection. You can type instead.")
                    error == SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS -> problem("Kinetic needs the microphone to listen.")
                    else -> problem("Didn't catch that.")
                }
            }
            override fun onRmsChanged(rms: Float) { level = ((rms + 2f) / 12f).coerceIn(0f, 1f) }
            override fun onReadyForSpeech(params: Bundle?) = Unit
            override fun onBeginningOfSpeech() = Unit
            override fun onBufferReceived(buffer: ByteArray?) = Unit
            override fun onEndOfSpeech() { level = 0f }
            override fun onEvent(type: Int, params: Bundle?) = Unit
        })
        speech.startListening(
            Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
                .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                .putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
                // Meals get listed with pauses: "two eggs… toast… and a coffee"
                .putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, 2000L),
        )
        recognizer = speech
        onDispose { finished = true; recognizer = null; speech.destroy() }
    }
    return Speech(partial, level) { recognizer?.stopListening() }
}

private fun Bundle?.best(): String? = this?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull()?.takeIf { it.isNotBlank() }
