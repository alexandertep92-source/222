package com.quickweb.stahlfach.ui

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp
import com.quickweb.stahlfach.R

// Lackierter Stahl und Messing, wie die Schließfachwand einer alten Bank.
val Brass = Color(0xFFE3BC66)
val Enamel = Color(0xFF0F1816)
val Door = Color(0xFF192622)
val DoorRaised = Color(0xFF22332E)
val Seam = Color(0xFF3A4F48)
val Paper = Color(0xFFEAF0EC)
val Muted = Color(0xFFA3B5AE)
val Alarm = Color(0xFFFF9C85)

private val Colors = darkColorScheme(
    primary = Brass, onPrimary = Color(0xFF2A1F05),
    primaryContainer = Color(0xFF4A3B15), onPrimaryContainer = Color(0xFFFFE3A8),
    secondary = Muted, onSecondary = Enamel,
    secondaryContainer = Color(0xFF4A3B15), onSecondaryContainer = Color(0xFFFFE3A8),
    background = Enamel, onBackground = Paper,
    surface = Enamel, onSurface = Paper, onSurfaceVariant = Muted,
    surfaceVariant = DoorRaised,
    surfaceContainerLowest = Enamel, surfaceContainerLow = Door, surfaceContainer = Door,
    surfaceContainerHigh = DoorRaised, surfaceContainerHighest = DoorRaised,
    outline = Color(0xFF7D918A), outlineVariant = Seam,
    error = Alarm, onError = Color(0xFF3B0B02),
    errorContainer = Color(0xFF4B1E14), onErrorContainer = Color(0xFFFFDAD1),
)

val Barlow = FontFamily(
    Font(R.font.barlow_400, FontWeight.Normal),
    Font(R.font.barlow_500, FontWeight.Medium),
    Font(R.font.barlow_600, FontWeight.SemiBold),
)

/** Für Überschriften und die Ziffern des Tastenfelds. */
val Stamped = FontFamily(Font(R.font.barlow_condensed_600, FontWeight.SemiBold))

private fun text(size: Int, line: Int, weight: FontWeight = FontWeight.Normal, family: FontFamily = Barlow) =
    TextStyle(fontFamily = family, fontWeight = weight, fontSize = size.sp, lineHeight = line.sp)

private val Type = Typography(
    displaySmall = text(38, 42, FontWeight.SemiBold, Stamped),
    headlineMedium = text(30, 34, FontWeight.SemiBold, Stamped),
    headlineSmall = text(25, 30, FontWeight.SemiBold, Stamped),
    titleLarge = text(24, 28, FontWeight.SemiBold, Stamped),
    titleMedium = text(17, 23, FontWeight.Medium),
    titleSmall = text(15, 20, FontWeight.Medium),
    bodyLarge = text(17, 25), bodyMedium = text(15, 22), bodySmall = text(13, 18),
    labelLarge = text(15, 20, FontWeight.SemiBold),
    labelMedium = text(13, 16, FontWeight.Medium),
    labelSmall = text(12, 15, FontWeight.Medium),
)

@Composable
fun StahlfachTheme(content: @Composable () -> Unit) =
    MaterialTheme(colorScheme = Colors, typography = Type, content = content)
