package com.wclbg.app.ui

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.wclbg.app.data.YouTubeRepository
import com.wclbg.app.model.SongTrack
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class PlayerUiState(
    val query: String = "",
    val isSearching: Boolean = false,
    val apiConfigured: Boolean = false,
    val searchResults: List<SongTrack> = emptyList(),
    val queue: List<SongTrack> = emptyList(),
    val currentTrack: SongTrack? = null,
    val isPlaying: Boolean = false,
    val currentSeconds: Float = 0f,
    val durationSeconds: Float = 0f,
    val backgroundPlaybackEnabled: Boolean = true,
    val errorMessage: String? = null
)

class PlayerViewModel(application: Application) : AndroidViewModel(application) {

    private val repository = YouTubeRepository(application.applicationContext)

    private val _uiState = MutableStateFlow(
        PlayerUiState(apiConfigured = repository.isApiKeyConfigured())
    )
    val uiState: StateFlow<PlayerUiState> = _uiState.asStateFlow()

    fun updateQuery(newQuery: String) {
        _uiState.update { it.copy(query = newQuery, errorMessage = null) }
    }

    fun searchOrPlayLink() {
        val raw = _uiState.value.query.trim()
        if (raw.isBlank()) return

        // Direct YouTube URL / Video ID support works immediately even before API key is added
        val directId = YouTubeRepository.extractVideoId(raw)
        if (directId != null) {
            val directTrack = SongTrack(
                id = directId,
                title = "YouTube Track ($directId)",
                channelTitle = "Direct Link",
                thumbnailUrl = "https://i.ytimg.com/vi/$directId/hqdefault.jpg"
            )
            playTrack(directTrack)
            return
        }

        viewModelScope.launch {
            _uiState.update { it.copy(isSearching = true, errorMessage = null) }
            val result = repository.searchSongs(raw)
            result.onSuccess { tracks ->
                _uiState.update {
                    it.copy(
                        isSearching = false,
                        searchResults = tracks,
                        errorMessage = if (tracks.isEmpty()) "No playable tracks found." else null
                    )
                }
            }.onFailure { err ->
                _uiState.update {
                    it.copy(
                        isSearching = false,
                        errorMessage = err.message ?: "YouTube API search failed."
                    )
                }
            }
        }
    }

    fun playTrack(track: SongTrack) {
        _uiState.update { state ->
            val updatedQueue = if (state.queue.any { it.id == track.id }) {
                state.queue
            } else {
                listOf(track) + state.queue
            }
            state.copy(
                currentTrack = track,
                queue = updatedQueue,
                isPlaying = true,
                currentSeconds = 0f,
                durationSeconds = track.durationSeconds.toFloat(),
                errorMessage = null
            )
        }
    }

    fun addToQueue(track: SongTrack) {
        _uiState.update { state ->
            if (state.queue.any { it.id == track.id }) state
            else state.copy(queue = state.queue + track)
        }
    }

    fun nextTrack(): SongTrack? {
        val state = _uiState.value
        val q = state.queue
        if (q.isEmpty()) return null
        val idx = q.indexOfFirst { it.id == state.currentTrack?.id }
        val next = if (idx >= 0 && idx + 1 < q.size) q[idx + 1] else q.first()
        playTrack(next)
        return next
    }

    fun previousTrack(): SongTrack? {
        val state = _uiState.value
        val q = state.queue
        if (q.isEmpty()) return null
        val idx = q.indexOfFirst { it.id == state.currentTrack?.id }
        val prev = if (idx > 0) q[idx - 1] else q.last()
        playTrack(prev)
        return prev
    }

    fun setPlaying(playing: Boolean) {
        _uiState.update { it.copy(isPlaying = playing) }
    }

    fun updateProgress(currentSec: Float, durationSec: Float) {
        _uiState.update {
            it.copy(
                currentSeconds = currentSec,
                durationSeconds = if (durationSec > 0f) durationSec else it.durationSeconds
            )
        }
    }

    fun toggleBackgroundPlayback() {
        _uiState.update { it.copy(backgroundPlaybackEnabled = !it.backgroundPlaybackEnabled) }
    }
}
