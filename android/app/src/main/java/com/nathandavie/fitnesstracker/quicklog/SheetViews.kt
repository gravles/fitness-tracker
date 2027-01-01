package com.nathandavie.fitnesstracker.quicklog

import android.view.HapticFeedbackConstants
import androidx.compose.animation.core.MutableTransitionState
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.slideInVertically
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.scale
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.nathandavie.fitnesstracker.R
import kotlinx.coroutines.launch

private val LocalPalette = compositionLocalOf { Palette.Dark }

@Composable
fun QuickLogTheme(content: @Composable () -> Unit) {
    val dark = isSystemInDarkTheme()
    val p = if (dark) Palette.Dark else Palette.Light
    val colors = (if (dark) darkColorScheme() else lightColorScheme()).copy(
        primary = p.blue, surface = p.background, onSurface = p.text, onSurfaceVariant = p.muted, outline = p.border, background = p.background, onBackground = p.text,
    )
    androidx.compose.runtime.CompositionLocalProvider(LocalPalette provides p) { MaterialTheme(colors, content = content) }
}

/** The panel itself: dimmed backdrop, tap outside to close, stays above the keyboard. */
@Composable
fun QuickLogSheet(onClose: () -> Unit, content: @Composable () -> Unit) = QuickLogTheme {
    val shown = remember { MutableTransitionState(false).apply { targetState = true } }
    Box(Modifier.fillMaxSize()) {
        Box(
            Modifier.fillMaxSize().background(Color.Black.copy(alpha = 0.5f))
                .clickable(remember { MutableInteractionSource() }, indication = null, onClickLabel = "Close", onClick = onClose),
        )
        AnimatedVisibility(shown, Modifier.align(Alignment.BottomCenter), enter = slideInVertically { it }) {
            Column(
                Modifier.statusBarsPadding().widthIn(max = 560.dp).fillMaxWidth()
                    .clip(RoundedCornerShape(topStart = 28.dp, topEnd = 28.dp)).background(LocalPalette.current.background)
                    .clickable(remember { MutableInteractionSource() }, indication = null, onClick = {})
                    .imePadding().navigationBarsPadding().padding(horizontal = 20.dp, vertical = 20.dp),
            ) { content() }
        }
    }
}

@Composable
private fun Title(text: String) = Text(text, color = LocalPalette.current.text, fontSize = 20.sp, fontWeight = FontWeight.Bold)

@Composable
private fun MainButton(text: String, enabled: Boolean = true, modifier: Modifier = Modifier, onClick: () -> Unit) = Button(
    onClick, modifier.fillMaxWidth().heightIn(min = 52.dp), enabled,
    shape = RoundedCornerShape(16.dp),
    colors = ButtonDefaults.buttonColors(containerColor = Palette.Action, contentColor = Color.White),
) { Text(text, fontSize = 16.sp, fontWeight = FontWeight.Bold) }

@Composable
private fun QuietButton(text: String, modifier: Modifier = Modifier, onClick: () -> Unit) =
    TextButton(onClick, modifier.heightIn(min = 48.dp)) { Text(text, color = LocalPalette.current.blue, fontSize = 15.sp, fontWeight = FontWeight.SemiBold) }

@Composable
fun ListeningView(partial: String, level: Float, onDone: () -> Unit, onType: () -> Unit) {
    val p = LocalPalette.current
    val scale by animateFloatAsState(1f + level * 0.35f, label = "voice level")
    Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally) {
        Title("What did you eat?")
        Text(
            partial.ifBlank { "Try “two eggs, toast and a coffee”" },
            color = if (partial.isBlank()) p.muted else p.text, fontSize = 18.sp, textAlign = TextAlign.Center,
            modifier = Modifier.fillMaxWidth().padding(vertical = 20.dp).heightIn(min = 52.dp),
        )
        Box(Modifier.size(104.dp), contentAlignment = Alignment.Center) {
            Box(Modifier.size(76.dp).scale(scale).background(p.goldTint, CircleShape))
            IconButton(onDone, Modifier.size(68.dp).background(p.gold, CircleShape)) {
                Icon(painterResource(R.drawable.ic_ql_mic), "Done talking", Modifier.size(30.dp), tint = p.background)
            }
        }
        Text("Listening. Tap when you're done.", color = p.muted, fontSize = 13.sp, modifier = Modifier.padding(top = 8.dp))
        QuietButton("Type instead", onClick = onType)
    }
}

@Composable
fun WorkingView(message: String, heard: String?) {
    val p = LocalPalette.current
    Column(
        Modifier.fillMaxWidth().padding(vertical = 24.dp).semantics { liveRegion = LiveRegionMode.Polite },
        horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        heard?.let { Text("“$it”", color = p.text, fontSize = 18.sp, textAlign = TextAlign.Center) }
        CircularProgressIndicator(color = p.gold)
        Text(message, color = p.muted, fontSize = 15.sp)
    }
}

@Composable
fun ProblemView(message: String, onRetry: (() -> Unit)?, onType: (() -> Unit)?, action: String? = null, onAction: () -> Unit = {}) {
    Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(
            message, color = LocalPalette.current.text, fontSize = 17.sp, textAlign = TextAlign.Center,
            modifier = Modifier.padding(vertical = 16.dp).semantics { liveRegion = LiveRegionMode.Polite },
        )
        action?.let { MainButton(it, onClick = onAction) }
        onRetry?.let { MainButton("Try again", onClick = it) }
        onType?.let { QuietButton("Type instead", onClick = it) }
    }
}

@Composable
fun TypeView(initial: String, onSubmit: (String) -> Unit) {
    var text by remember { mutableStateOf(initial) }
    val focus = remember { FocusRequester() }
    LaunchedEffect(Unit) { focus.requestFocus() }
    Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
        Title("What did you eat?")
        OutlinedTextField(
            text, { text = it }, Modifier.fillMaxWidth().focusRequester(focus),
            placeholder = { Text("Two eggs, toast and a coffee") },
            shape = RoundedCornerShape(16.dp), maxLines = 4,
            keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences, imeAction = ImeAction.Done),
            keyboardActions = KeyboardActions(onDone = { if (text.isNotBlank()) onSubmit(text.trim()) }),
        )
        MainButton("Continue", enabled = text.isNotBlank()) { onSubmit(text.trim()) }
    }
}

/** Check what was heard or scanned, set portions, log. */
@Composable
fun ReviewView(step: Step.Review, onLog: (List<Food>) -> Unit) {
    val p = LocalPalette.current
    var foods by remember(step) { mutableStateOf(step.foods) }
    var countDrinks by remember(step) { mutableStateOf(true) }
    var saving by remember(step) { mutableStateOf(false) }
    val drinks = foods.sumOf { it.drinks * it.quantity }

    Column {
        Title("Does this look right?")
        step.heard?.let { Text("“$it”", color = p.muted, fontSize = 15.sp, modifier = Modifier.padding(top = 4.dp)) }
        Column(Modifier.weight(1f, fill = false).verticalScroll(rememberScrollState()).padding(vertical = 12.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
            foods.forEachIndexed { i, food ->
                fun change(by: Double) { foods = foods.toMutableList().also { it[i] = food.copy(quantity = (food.quantity + by).coerceIn(0.5, 20.0)) } }
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text(food.name, color = p.text, fontSize = 16.sp, fontWeight = FontWeight.SemiBold, maxLines = 2, overflow = TextOverflow.Ellipsis)
                        Text(food.summary(), color = p.muted, fontSize = 14.sp)
                    }
                    RoundIcon(R.drawable.ic_ql_minus, "Less ${food.name}", enabled = food.quantity > 0.5) { change(-0.5) }
                    Text("${food.quantity.short()}×", color = p.text, fontSize = 16.sp, fontWeight = FontWeight.Bold, textAlign = TextAlign.Center, modifier = Modifier.widthIn(min = 44.dp))
                    RoundIcon(R.drawable.ic_ql_plus, "More ${food.name}") { change(0.5) }
                    if (foods.size > 1) IconButton({ foods = foods - food }, Modifier.size(48.dp)) {
                        Icon(painterResource(R.drawable.ic_ql_close), "Remove ${food.name}", Modifier.size(20.dp), tint = p.muted)
                    }
                }
            }
            if (drinks > 0) Row(
                Modifier.fillMaxWidth().heightIn(min = 48.dp).clickable { countDrinks = !countDrinks },
                verticalAlignment = Alignment.CenterVertically,
            ) {
                androidx.compose.material3.Checkbox(countDrinks, { countDrinks = it })
                Text("Also count ${drinks.short()} standard drink${if (drinks == 1.0) "" else "s"}", color = p.text, fontSize = 15.sp)
            }
        }
        MainButton("Log ${if (foods.size > 1) "${foods.size} items" else "it"} · ${foods.sumOf { it.totalCalories }} kcal", enabled = !saving) {
            saving = true // a double tap must not log twice
            onLog(if (countDrinks) foods else foods.map { it.copy(drinks = 0.0) })
        }
    }
}

@Composable
private fun RoundIcon(icon: Int, label: String, enabled: Boolean = true, onClick: () -> Unit) {
    val p = LocalPalette.current
    IconButton(onClick, Modifier.size(48.dp), enabled) {
        Box(Modifier.size(40.dp).background(p.raised, CircleShape), contentAlignment = Alignment.Center) {
            Icon(painterResource(icon), label, Modifier.size(18.dp), tint = if (enabled) p.text else p.border)
        }
    }
}

/** Favorites and everything eaten lately. One tap logs; the row then offers Undo. */
@Composable
fun SearchView(onProblem: (Step) -> Unit, onType: (String) -> Unit) {
    val context = LocalContext.current
    val view = LocalView.current
    val scope = rememberCoroutineScope()
    val p = LocalPalette.current
    val state by remember { QuickLogStore.get(context).state }.collectAsState()
    var query by remember { mutableStateOf("") }
    // Frozen while open, so rows don't jump when fresh data arrives mid-tap
    var foods by remember { mutableStateOf(state.foods) }
    if (foods.isEmpty() && state.foods.isNotEmpty()) foods = state.foods
    var logged by remember { mutableStateOf(mapOf<String, Entry>()) }
    val day = QuickLog.today()

    if (!state.connected) LaunchedEffect(Unit) { onProblem(Step.Problem("The widget was disconnected. Open Kinetic to reconnect.", null)) }

    val matching = foods.filter { it.name.contains(query.trim(), ignoreCase = true) }
    val (favorites, recent) = matching.partition { it.favorite }

    @Composable
    fun FoodRow(food: Food) {
        val entry = logged[food.key]
        Row(
            Modifier.fillMaxWidth().heightIn(min = 60.dp).clip(RoundedCornerShape(14.dp))
                .background(if (entry != null) p.goldTint else Color.Transparent)
                .clickable(onClickLabel = if (entry == null) "Log" else "Undo") {
                    view.performHapticFeedback(HapticFeedbackConstants.CONTEXT_CLICK)
                    scope.launch {
                        if (entry == null) QuickLog.log(context, listOf(food), "manual").firstOrNull()?.let { logged = logged + (food.key to it) }
                        else { QuickLog.undo(context, entry); logged = logged - food.key }
                    }
                }
                .padding(horizontal = 12.dp, vertical = 8.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Column(Modifier.weight(1f)) {
                Text(food.name, color = p.text, fontSize = 16.sp, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                Text(food.summary(), color = p.muted, fontSize = 14.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
            if (entry != null) Text("Undo", color = p.gold, fontSize = 15.sp, fontWeight = FontWeight.Bold)
            else Icon(painterResource(R.drawable.ic_ql_plus), null, Modifier.size(20.dp), tint = p.gold)
        }
    }

    Column {
        Row(horizontalArrangement = Arrangement.spacedBy(20.dp)) {
            GoalBar(state.calorieGoal(day), p.green, Modifier.weight(1f))
            GoalBar(state.proteinGoal(day), p.blue, Modifier.weight(1f))
        }
        OutlinedTextField(
            query, { query = it }, Modifier.fillMaxWidth().padding(vertical = 14.dp),
            placeholder = { Text("Search your foods") }, singleLine = true, shape = RoundedCornerShape(16.dp),
            leadingIcon = { Icon(painterResource(R.drawable.ic_ql_search), null, Modifier.size(20.dp)) },
            keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
        )
        LazyColumn(Modifier.weight(1f, fill = false)) {
            if (favorites.isNotEmpty()) {
                item { SectionLabel("Favorites") }
                items(favorites, key = { "f" + it.key }) { FoodRow(it) }
            }
            if (recent.isNotEmpty()) {
                item { SectionLabel("Recent") }
                items(recent, key = { "r" + it.key }) { FoodRow(it) }
            }
            if (matching.isEmpty()) item {
                Column(Modifier.fillMaxWidth().padding(vertical = 20.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                    Text(if (query.isBlank()) "Foods you log will show up here." else "Nothing you've eaten matches “${query.trim()}”.", color = p.muted, fontSize = 15.sp, textAlign = TextAlign.Center)
                    if (query.isNotBlank()) QuietButton("Log “${query.trim()}” anyway") { onType(query.trim()) }
                }
            }
        }
    }
}

@Composable
private fun SectionLabel(text: String) =
    Text(text, color = LocalPalette.current.muted, fontSize = 13.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.padding(start = 12.dp, top = 8.dp, bottom = 4.dp))

@Composable
private fun GoalBar(goal: Goal, color: Color, modifier: Modifier) {
    val p = LocalPalette.current
    Column(modifier.clearAndSetSemantics { contentDescription = goal.spoken }, verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Row(verticalAlignment = Alignment.Bottom) {
            Text(goal.amount, color = p.text, fontSize = 20.sp, fontWeight = FontWeight.Bold, modifier = Modifier.alignByBaseline())
            Text(" ${goal.outOf}", color = p.muted, fontSize = 13.sp, modifier = Modifier.alignByBaseline())
        }
        LinearProgressIndicator({ goal.progress }, Modifier.fillMaxWidth(), color = color, trackColor = p.track, drawStopIndicator = {})
        Text(goal.caption, color = p.muted, fontSize = 13.sp)
    }
}
