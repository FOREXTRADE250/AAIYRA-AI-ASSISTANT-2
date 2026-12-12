package com.prince.aaiyra.tools

import android.content.Context
import android.content.Intent
import com.prince.aaiyra.domain.models.ToolExecutionResult

class AppLauncher(private val context: Context) {
    fun openApp(packageNameOrLabel: String): ToolExecutionResult {
        val pm = context.packageManager
        val directIntent = pm.getLaunchIntentForPackage(packageNameOrLabel)
        if (directIntent != null) {
            directIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            context.startActivity(directIntent)
            return ToolExecutionResult("openApp", true, "Opened $packageNameOrLabel")
        }

        val launcherIntent = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
        val apps = pm.queryIntentActivities(launcherIntent, 0)
        val match = apps.firstOrNull {
            val label = it.loadLabel(pm).toString()
            label.contains(packageNameOrLabel, ignoreCase = true) ||
                it.activityInfo.packageName.contains(packageNameOrLabel, ignoreCase = true)
        }

        return if (match != null) {
            val launch = pm.getLaunchIntentForPackage(match.activityInfo.packageName)
            if (launch != null) {
                launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                context.startActivity(launch)
                ToolExecutionResult("openApp", true, "Launched ${match.loadLabel(pm)}")
            } else {
                ToolExecutionResult("openApp", false, "App found but cannot be launched directly.")
            }
        } else {
            ToolExecutionResult("openApp", false, "No installed app matched '$packageNameOrLabel'.")
        }
    }
}
