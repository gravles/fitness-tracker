package com.nathandavie.fitnesstracker.quicklog

import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.DpSize
import androidx.compose.ui.unit.TextUnit
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.glance.ColorFilter
import androidx.glance.GlanceId
import androidx.glance.GlanceModifier
import androidx.glance.Image
import androidx.glance.ImageProvider
import androidx.glance.LocalContext
import androidx.glance.LocalSize
import androidx.glance.action.ActionParameters
import androidx.glance.action.actionParametersOf
import androidx.glance.action.clickable
import androidx.glance.appwidget.GlanceAppWidget
import androidx.glance.appwidget.GlanceAppWidgetReceiver
import androidx.glance.appwidget.LinearProgressIndicator
import androidx.glance.appwidget.SizeMode
import androidx.glance.appwidget.action.ActionCallback
import androidx.glance.appwidget.action.actionRunCallback
import androidx.glance.appwidget.action.actionStartActivity
import androidx.glance.appwidget.appWidgetBackground
import androidx.glance.appwidget.cornerRadius
import androidx.glance.appwidget.provideContent
import androidx.glance.background
import androidx.glance.color.ColorProvider
import androidx.glance.layout.Alignment
import androidx.glance.layout.Box
import androidx.glance.layout.Column
import androidx.glance.layout.Row
import androidx.glance.layout.Spacer
import androidx.glance.layout.fillMaxHeight
import androidx.glance.layout.fillMaxSize
import androidx.glance.layout.fillMaxWidth
import androidx.glance.layout.height
import androidx.glance.layout.padding
import androidx.glance.layout.size
import androidx.glance.layout.width
import androidx.glance.semantics.contentDescription
import androidx.glance.semantics.semantics
import androidx.glance.text.FontWeight
import androidx.glance.text.Text
import androidx.glance.text.TextStyle
import androidx.glance.unit.ColorProvider
import com.nathandavie.fitnesstracker.MainActivity
import com.nathandavie.fitnesstracker.R

class QuickLogWidgetReceiver : GlanceAppWidgetReceiver() {
    override val glanceAppWidget: GlanceAppWidget = QuickLogWidget()

    /** Also Android's half-hourly tick: picks up food logged on the watch or the web. */
    override fun onUpdate(context: Context, appWidgetManager: android.appwidget.AppWidgetManager, appWidgetIds: IntArray) {
        super.onUpdate(context, appWidgetManager, appWidgetIds)
        if (QuickLogStore.get(context).state.value.connected) QuickLog.enqueue(context)
    }
}

/** Where a tap in the widget leads. */
object Open {
    fun sheet(context: Context, mode: String): Intent = Intent(context, QuickLogActivity::class.java)
        .setData(Uri.parse("quicklog://$mode")) // keeps the pending intents apart
        .putExtra(QuickLogActivity.MODE, mode)
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TASK)

    /** Screens are listed in src/lib/quick-log-widget.ts */
    fun app(context: Context, screen: String): Intent = Intent(Intent.ACTION_VIEW, Uri.parse("com.nathandavie.fitnesstracker://open/$screen"))
        .setClass(context, MainActivity::class.java)
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
}

private val FOOD_KEY = ActionParameters.Key<String>("food")
private val ENTRY_ID = ActionParameters.Key<String>("entry")

class LogUsualAction : ActionCallback {
    override suspend fun onAction(context: Context, glanceId: GlanceId, parameters: ActionParameters) {
        val key = parameters[FOOD_KEY] ?: return
        val state = QuickLogStore.get(context).state.value
        // The button becomes Undo on the first tap; a second tap in flight must not log again
        val food = state.usuals.firstOrNull { it.key == key }?.takeIf { state.undoEntry(it) == null } ?: return
        QuickLog.log(context, listOf(food), "manual")
    }
}

class UndoAction : ActionCallback {
    override suspend fun onAction(context: Context, glanceId: GlanceId, parameters: ActionParameters) {
        val entry = QuickLogStore.get(context).state.value.undoable.firstOrNull { it.id == parameters[ENTRY_ID] } ?: return
        QuickLog.undo(context, entry)
    }
}

/** Today's calories and protein, usuals to log with one tap, and ways into the sheet. */
class QuickLogWidget : GlanceAppWidget() {
    override val sizeMode = SizeMode.Responsive(setOf(BAR, GOALS, ONE_ROW, TWO_ROWS))

    override suspend fun provideGlance(context: Context, id: GlanceId) {
        val store = QuickLogStore.get(context)
        provideContent {
            val state by store.state.collectAsState()
            WidgetContent(state, QuickLog.today())
        }
    }

    companion object {
        val BAR = DpSize(220.dp, 50.dp)
        val GOALS = DpSize(220.dp, 130.dp)
        val ONE_ROW = DpSize(220.dp, 190.dp)
        val TWO_ROWS = DpSize(220.dp, 250.dp)
    }
}

private fun both(pick: (Palette) -> Color): ColorProvider = ColorProvider(day = pick(Palette.Light), night = pick(Palette.Dark))
private fun style(color: (Palette) -> Color, size: TextUnit, weight: FontWeight = FontWeight.Normal) =
    TextStyle(color = both(color), fontSize = size, fontWeight = weight)

@Composable
fun WidgetContent(state: QuickLogState, today: String) {
    val context = LocalContext.current
    val height = LocalSize.current.height
    val bar = height < QuickLogWidget.GOALS.height
    val base = GlanceModifier.fillMaxSize().appWidgetBackground().cornerRadius(24.dp).background(both { it.background })

    if (!state.connected) {
        Row(
            base.padding(16.dp).clickable(actionStartActivity(Open.app(context, "connect"))),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Column {
                Text(if (state.revoked) "Widget disconnected" else "Connect to Kinetic", style = style({ it.text }, 16.sp, FontWeight.Bold))
                Text("Tap to open the app and ${if (state.revoked) "reconnect" else "finish setup"}", style = style({ it.muted }, 13.sp))
            }
        }
        return
    }

    val calories = state.calorieGoal(today)
    val protein = state.proteinGoal(today)

    if (bar) {
        Row(base.padding(horizontal = 12.dp), verticalAlignment = Alignment.CenterVertically) {
            Column(GlanceModifier.defaultWeight().clickable(actionStartActivity(Open.app(context, "eat")))) {
                Text("${calories.amount} ${calories.outOf} kcal", maxLines = 1, style = style({ it.text }, 14.sp, FontWeight.Bold))
                Text("${protein.amount} ${protein.outOf} protein", maxLines = 1, style = style({ it.muted }, 13.sp))
            }
            IconAction(R.drawable.ic_ql_mic, "Log food by voice", "voice")
            Spacer(GlanceModifier.width(6.dp))
            IconAction(R.drawable.ic_ql_scan, "Scan a barcode", "scan")
            Spacer(GlanceModifier.width(6.dp))
            IconAction(R.drawable.ic_ql_search, "Favorites and recent foods", "search")
        }
        return
    }

    Column(base.padding(12.dp)) {
        Row(GlanceModifier.fillMaxWidth().clickable(actionStartActivity(Open.app(context, "eat")))) {
            GoalBlock(calories, { it.green }, GlanceModifier.defaultWeight())
            Spacer(GlanceModifier.width(16.dp))
            GoalBlock(protein, { it.blue }, GlanceModifier.defaultWeight())
        }

        val rows = when {
            height >= QuickLogWidget.TWO_ROWS.height -> 2
            height >= QuickLogWidget.ONE_ROW.height -> 1
            else -> 0
        }
        val note = state.problem ?: if (state.usuals.isEmpty() && state.loaded) "Your usual foods will show up here" else null
        if (rows > 0 && state.usuals.isNotEmpty() && state.problem == null) {
            state.usuals.take(rows * 2).chunked(2).forEach { pair ->
                Spacer(GlanceModifier.height(8.dp))
                Row(GlanceModifier.fillMaxWidth().defaultWeight()) {
                    UsualChip(pair[0], state, GlanceModifier.defaultWeight())
                    Spacer(GlanceModifier.width(8.dp))
                    if (pair.size > 1) UsualChip(pair[1], state, GlanceModifier.defaultWeight()) else Spacer(GlanceModifier.defaultWeight())
                }
            }
        } else if (rows > 0) {
            Box(GlanceModifier.fillMaxWidth().defaultWeight(), contentAlignment = Alignment.Center) {
                note?.let { Text(it, style = style({ p -> if (state.problem != null) p.danger else p.muted }, 13.sp)) }
            }
        } else {
            Spacer(GlanceModifier.defaultWeight())
        }

        Spacer(GlanceModifier.height(8.dp))
        Row(GlanceModifier.fillMaxWidth()) {
            LabelAction(R.drawable.ic_ql_mic, "Speak", "Log food by voice", "voice", GlanceModifier.defaultWeight())
            Spacer(GlanceModifier.width(8.dp))
            LabelAction(R.drawable.ic_ql_scan, "Scan", "Scan a barcode", "scan", GlanceModifier.defaultWeight())
            Spacer(GlanceModifier.width(8.dp))
            LabelAction(R.drawable.ic_ql_search, "Foods", "Favorites and recent foods", "search", GlanceModifier.defaultWeight())
        }
    }
}

@Composable
private fun GoalBlock(goal: Goal, color: (Palette) -> Color, modifier: GlanceModifier) {
    Column(modifier.semantics { contentDescription = goal.spoken }) {
        Row(verticalAlignment = Alignment.Bottom) {
            Text(goal.amount, maxLines = 1, style = style({ it.text }, 20.sp, FontWeight.Bold))
            Text(" ${goal.outOf}", maxLines = 1, style = style({ it.muted }, 12.sp), modifier = GlanceModifier.padding(bottom = 2.dp))
        }
        LinearProgressIndicator(goal.progress, GlanceModifier.fillMaxWidth().height(5.dp).cornerRadius(3.dp), both(color), both { it.track })
        Spacer(GlanceModifier.height(3.dp))
        Text(goal.caption, maxLines = 1, style = style({ it.muted }, 12.sp))
    }
}

/** Tap logs it. The same spot then offers Undo, so a stray tap on the home screen costs nothing. */
@Composable
private fun UsualChip(food: Food, state: QuickLogState, modifier: GlanceModifier) {
    val done = state.undoEntry(food)
    val action = if (done == null) actionRunCallback<LogUsualAction>(actionParametersOf(FOOD_KEY to food.key))
    else actionRunCallback<UndoAction>(actionParametersOf(ENTRY_ID to done.id))
    Row(
        modifier.fillMaxHeight().cornerRadius(14.dp).background(both { if (done == null) it.raised else it.goldTint })
            .padding(horizontal = 10.dp).clickable(action)
            .semantics { contentDescription = if (done == null) "Log ${food.name}, ${food.totalCalories} calories" else "${food.name} logged. Undo" },
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Column(GlanceModifier.defaultWeight()) {
            Text(food.name, maxLines = 1, style = style({ it.text }, 13.sp, FontWeight.Medium))
            Text(
                if (done == null) "${food.totalCalories} kcal · ${food.totalProtein}g" else "Logged · Undo",
                maxLines = 1,
                style = style({ if (done == null) it.muted else it.gold }, 12.sp, if (done == null) FontWeight.Normal else FontWeight.Bold),
            )
        }
        Icon(if (done == null) R.drawable.ic_ql_plus else R.drawable.ic_ql_check, 16.dp) { it.gold }
    }
}

@Composable
private fun Icon(resource: Int, size: Dp, color: (Palette) -> Color) {
    Image(ImageProvider(resource), contentDescription = null, modifier = GlanceModifier.size(size), colorFilter = ColorFilter.tint(both(color)))
}

@Composable
private fun LabelAction(icon: Int, label: String, description: String, mode: String, modifier: GlanceModifier) {
    Row(
        modifier.height(44.dp).cornerRadius(22.dp).background(both { it.goldTint })
            .clickable(actionStartActivity(Open.sheet(LocalContext.current, mode)))
            .semantics { contentDescription = description },
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Icon(icon, 18.dp) { it.gold }
        Spacer(GlanceModifier.width(6.dp))
        Text(label, maxLines = 1, style = style({ it.gold }, 13.sp, FontWeight.Bold))
    }
}

@Composable
private fun IconAction(icon: Int, description: String, mode: String) {
    Box(
        GlanceModifier.size(44.dp).cornerRadius(22.dp).background(both { it.goldTint })
            .clickable(actionStartActivity(Open.sheet(LocalContext.current, mode)))
            .semantics { contentDescription = description },
        contentAlignment = Alignment.Center,
    ) { Icon(icon, 20.dp) { it.gold } }
}
