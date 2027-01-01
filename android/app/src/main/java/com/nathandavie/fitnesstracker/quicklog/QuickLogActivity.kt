package com.nathandavie.fitnesstracker.quicklog

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Bundle
import android.view.HapticFeedbackConstants
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.core.content.ContextCompat
import androidx.lifecycle.lifecycleScope
import com.google.mlkit.vision.barcode.common.Barcode
import com.google.mlkit.vision.codescanner.GmsBarcodeScannerOptions
import com.google.mlkit.vision.codescanner.GmsBarcodeScanning
import kotlinx.coroutines.launch
import java.io.IOException

/** What the sheet is showing. */
sealed interface Step {
    data object Listening : Step
    data class Working(val message: String, val heard: String? = null) : Step
    data class Review(val foods: List<Food>, val heard: String?, val source: String) : Step
    data class Type(val text: String = "") : Step
    data class Problem(val message: String, val retry: Step?) : Step
    data object Scanning : Step
    data object Search : Step
    data object Workout : Step
}

/**
 * The sheet that slides over the home screen for voice, barcode and search.
 * Fully native, so it opens at once instead of waiting for the app to load.
 */
class QuickLogActivity : ComponentActivity() {
    private var start by mutableStateOf<Step>(Step.Search)
    private var opened by mutableIntStateOf(0)

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        if (!QuickLogStore.get(this).state.value.connected) {
            startActivity(Open.app(this, "connect"))
            finish()
            return
        }
        read(intent)
        QuickLog.enqueue(this) // fresh totals and foods while the user decides
        setContent { Sheet() }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        read(intent)
    }

    private fun read(intent: Intent) {
        start = when (intent.getStringExtra(MODE)) {
            "voice" -> Step.Listening
            "scan" -> Step.Scanning
            else -> Step.Search
        }
        opened++
    }

    @Composable
    private fun Sheet() {
        var step by remember(opened) { mutableStateOf(start) }
        val scope = rememberCoroutineScope()

        fun understand(text: String) {
            step = Step.Working("Working it out…", text)
            scope.launch { step = parse(text) }
        }

        QuickLogSheet(onClose = ::finish) {
            when (val now = step) {
                Step.Listening -> Listening(onHeard = ::understand, onProblem = { step = it }, onType = { step = Step.Type() })
                Step.Scanning -> {
                    WorkingView("Opening the scanner…", null)
                    LaunchedEffect(opened) { scan { step = it } }
                }
                is Step.Working -> WorkingView(now.message, now.heard)
                is Step.Type -> TypeView(now.text, onSubmit = ::understand)
                is Step.Problem -> ProblemView(now.message, onRetry = now.retry?.let { r -> { step = r } }, onType = if (now.retry is Step.Type) null else ({ step = Step.Type() }))
                is Step.Review -> ReviewView(now, onLog = { save(it, now.source) })
                Step.Search -> SearchView(onProblem = { step = it }, onType = { step = Step.Type(it) })
                Step.Workout -> ProblemView("That sounds like a workout. Log it in the app.", onRetry = null, onType = null, action = "Open workouts") {
                    startActivity(Open.app(this@QuickLogActivity, "workout"))
                    finish()
                }
            }
        }
    }

    private suspend fun parse(text: String): Step {
        val key = QuickLogStore.get(this).apiKey ?: return Step.Problem("The widget isn't connected. Open Kinetic to reconnect.", null)
        return try {
            val answer = QuickLogApi.parse(key, text)
            val foods = answer.optJSONObject("data")?.optJSONArray("items").objects().map(Food::fromJson)
            when {
                answer.optString("intent") == "log_workout" -> Step.Workout
                foods.isEmpty() -> Step.Problem("Couldn't find any food in “$text”.", Step.Listening)
                else -> Step.Review(foods, text, "voice")
            }
        } catch (e: KeyRejected) {
            QuickLogStore.get(this).markRevoked()
            QuickLog.enqueue(this)
            Step.Problem("The widget was disconnected. Open Kinetic to reconnect.", null)
        } catch (e: IOException) {
            // Keep what was said: nobody should have to repeat themselves
            Step.Problem("No connection, so that couldn't be worked out. Your words are kept.", Step.Type(text))
        } catch (e: RequestRefused) {
            Step.Problem("That didn't work. Try saying it differently.", Step.Listening)
        }
    }

    private fun scan(show: (Step) -> Unit) {
        val options = GmsBarcodeScannerOptions.Builder()
            .setBarcodeFormats(Barcode.FORMAT_EAN_13, Barcode.FORMAT_EAN_8, Barcode.FORMAT_UPC_A, Barcode.FORMAT_UPC_E)
            .enableAutoZoom()
            .build()
        GmsBarcodeScanning.getClient(this, options).startScan()
            .addOnSuccessListener { barcode ->
                val code = barcode.rawValue
                if (code.isNullOrBlank()) { show(Step.Problem("Couldn't read that barcode.", Step.Scanning)); return@addOnSuccessListener }
                show(Step.Working("Looking up the product…"))
                lifecycleScope.launch {
                    show(
                        try {
                            QuickLogApi.lookUpBarcode(code)?.let { Step.Review(listOf(it), null, "barcode") }
                                ?: Step.Problem("That product isn't in the food database.", Step.Scanning)
                        } catch (e: IOException) {
                            Step.Problem("Couldn't look that up. Check your connection.", Step.Scanning)
                        },
                    )
                }
            }
            .addOnCanceledListener { finish() }
            .addOnFailureListener { show(Step.Problem("The scanner isn't ready yet. Google Play may still be installing it.", Step.Scanning)) }
    }

    private fun save(foods: List<Food>, source: String) {
        window.decorView.performHapticFeedback(HapticFeedbackConstants.CONFIRM)
        lifecycleScope.launch {
            QuickLog.log(applicationContext, foods, source)
            val name = foods.singleOrNull()?.name ?: "${foods.size} items"
            Toast.makeText(applicationContext, "Logged $name, ${foods.sumOf { it.totalCalories }} kcal", Toast.LENGTH_SHORT).show()
            finish()
        }
    }

    companion object {
        const val MODE = "mode"
    }
}

/** Asks for the microphone if needed, then listens until the speaker stops. */
@Composable
private fun Listening(onHeard: (String) -> Unit, onProblem: (Step) -> Unit, onType: () -> Unit) {
    val context = androidx.compose.ui.platform.LocalContext.current
    var allowed by remember { mutableStateOf(ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) }
    val ask = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        if (granted) allowed = true
        else onProblem(Step.Problem("Kinetic needs the microphone to listen. You can allow it in Android settings, or type instead.", null))
    }
    LaunchedEffect(Unit) { if (!allowed) ask.launch(Manifest.permission.RECORD_AUDIO) }
    if (allowed) {
        val speech = rememberSpeech(onHeard) { message -> onProblem(Step.Problem(message, Step.Listening)) }
        ListeningView(speech.partial, speech.level, onDone = speech.stop, onType = onType)
    } else {
        WorkingView("Waiting for microphone access…", null)
    }
}
