package com.prince.aaiyra.data.local

import android.content.Context
import androidx.datastore.preferences.core.booleanPreferencesKey
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.core.stringSetPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import com.prince.aaiyra.domain.models.AssistantMode
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map

private val Context.aaiyraDataStore by preferencesDataStore(name = "aaiyra_memory")

data class UserMemoryState(
    val onboardingDone: Boolean = false,
    val preferredLanguage: String = "auto",
    val assistantMode: AssistantMode = AssistantMode.FRIENDLY,
    val wakeWordEnabled: Boolean = false,
    val memories: Set<String> = emptySet()
)

class MemoryStore(private val context: Context) {
    private object Keys {
        val ONBOARDING_DONE = booleanPreferencesKey("onboarding_done")
        val PREFERRED_LANGUAGE = stringPreferencesKey("preferred_language")
        val ASSISTANT_MODE = stringPreferencesKey("assistant_mode")
        val WAKE_WORD = booleanPreferencesKey("wake_word_enabled")
        val MEMORIES = stringSetPreferencesKey("user_memories")
    }

    val state: Flow<UserMemoryState> = context.aaiyraDataStore.data.map { prefs ->
        val modeName = prefs[Keys.ASSISTANT_MODE] ?: AssistantMode.FRIENDLY.name
        UserMemoryState(
            onboardingDone = prefs[Keys.ONBOARDING_DONE] ?: false,
            preferredLanguage = prefs[Keys.PREFERRED_LANGUAGE] ?: "auto",
            assistantMode = runCatching { AssistantMode.valueOf(modeName) }.getOrDefault(AssistantMode.FRIENDLY),
            wakeWordEnabled = prefs[Keys.WAKE_WORD] ?: false,
            memories = prefs[Keys.MEMORIES] ?: emptySet()
        )
    }

    suspend fun completeOnboarding() {
        context.aaiyraDataStore.edit { it[Keys.ONBOARDING_DONE] = true }
    }

    suspend fun setLanguage(lang: String) {
        context.aaiyraDataStore.edit { it[Keys.PREFERRED_LANGUAGE] = lang }
    }

    suspend fun setMode(mode: AssistantMode) {
        context.aaiyraDataStore.edit { it[Keys.ASSISTANT_MODE] = mode.name }
    }

    suspend fun setWakeWordEnabled(enabled: Boolean) {
        context.aaiyraDataStore.edit { it[Keys.WAKE_WORD] = enabled }
    }

    suspend fun addMemory(fact: String) {
        context.aaiyraDataStore.edit { prefs ->
            val current = prefs[Keys.MEMORIES]?.toMutableSet() ?: mutableSetOf()
            current.add(fact.trim())
            prefs[Keys.MEMORIES] = current
        }
    }

    suspend fun deleteMemory(fact: String) {
        context.aaiyraDataStore.edit { prefs ->
            val current = prefs[Keys.MEMORIES]?.toMutableSet() ?: mutableSetOf()
            current.remove(fact)
            prefs[Keys.MEMORIES] = current
        }
    }

    suspend fun clearMemories() {
        context.aaiyraDataStore.edit { it.remove(Keys.MEMORIES) }
    }
}
