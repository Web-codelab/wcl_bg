package com.wclbg.app.ui

import android.Manifest
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.ServiceConnection
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import android.os.IBinder
import android.view.ViewGroup
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.activity.viewModels
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material.icons.filled.Pause
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.SkipNext
import androidx.compose.material.icons.filled.SkipPrevious
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.ContextCompat
import coil.compose.AsyncImage
import com.pierfrancescosoffritti.androidyoutubeplayer.core.player.PlayerConstants
import com.pierfrancescosoffritti.androidyoutubeplayer.core.player.YouTubePlayer
import com.pierfrancescosoffritti.androidyoutubeplayer.core.player.listeners.AbstractYouTubePlayerListener
import com.pierfrancescosoffritti.androidyoutubeplayer.core.player.views.YouTubePlayerView
import com.wclbg.app.model.SongTrack
import com.wclbg.app.service.BackgroundPlaybackService

private val ObsidianBg = Color(0xFF0B0C10)
private val StudioSurface = Color(0xFF13151B)
private val CrimsonAccent = Color(0xFFE11D48)

class MainActivity : ComponentActivity(), BackgroundPlaybackService.TransportListener {

    private val viewModel: PlayerViewModel by viewModels()
    private var youTubePlayer: YouTubePlayer? = null
    private var youTubePlayerViewRef: YouTubePlayerView? = null
    private var playbackService: BackgroundPlaybackService? = null
    private var serviceBound = false

    private val serviceConnection = object : ServiceConnection {
        override fun onServiceConnected(name: ComponentName?, service: IBinder?) {
            val binder = service as? BackgroundPlaybackService.LocalBinder ?: return
            playbackService = binder.getService().apply {
                transportListener = this@MainActivity
            }
            serviceBound = true
            val state = viewModel.uiState.value
            val track = state.currentTrack
            if (track != null && state.backgroundPlaybackEnabled) {
                playbackService?.updatePlayback(
                    title = track.title,
                    artist = track.channelTitle,
                    playing = state.isPlaying,
                    positionMs = (state.currentSeconds * 1000).toLong(),
                    durationMs = (state.durationSeconds * 1000).toLong()
                )
            }
        }

        override fun onServiceDisconnected(name: ComponentName?) {
            playbackService?.transportListener = null
            playbackService = null
            serviceBound = false
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        val serviceIntent = Intent(this, BackgroundPlaybackService::class.java)
        bindService(serviceIntent, serviceConnection, Context.BIND_AUTO_CREATE)

        setContent {
            MaterialTheme(
                colorScheme = darkColorScheme(
                    primary = CrimsonAccent,
                    background = ObsidianBg,
                    surface = StudioSurface
                )
            ) {
                val state by viewModel.uiState.collectAsState()
                RequestNotificationPermissionOnce()

                // Start Foreground Service only when track/playing state changes (safe on Android 12+)
                LaunchedEffect(state.currentTrack?.id, state.isPlaying, state.backgroundPlaybackEnabled) {
                    val track = state.currentTrack
                    if (track != null && state.backgroundPlaybackEnabled && state.isPlaying) {
                        val intent = Intent(this@MainActivity, BackgroundPlaybackService::class.java)
                        runCatching {
                            ContextCompat.startForegroundService(this@MainActivity, intent)
                        }
                    }
                }

                // Keep MediaSession metadata and progress updated on existing service
                LaunchedEffect(state.currentTrack, state.isPlaying, state.currentSeconds) {
                    val track = state.currentTrack ?: return@LaunchedEffect
                    if (state.backgroundPlaybackEnabled) {
                        playbackService?.updatePlayback(
                            title = track.title,
                            artist = track.channelTitle,
                            playing = state.isPlaying,
                            positionMs = (state.currentSeconds * 1000).toLong(),
                            durationMs = (state.durationSeconds * 1000).toLong()
                        )
                    }
                }

                LaunchedEffect(state.backgroundPlaybackEnabled) {
                    youTubePlayerViewRef?.enableBackgroundPlayback(state.backgroundPlaybackEnabled)
                }

                // Load newly selected track into YouTubePlayer
                LaunchedEffect(state.currentTrack?.id) {
                    val trackId = state.currentTrack?.id ?: return@LaunchedEffect
                    youTubePlayer?.loadVideo(trackId, 0f)
                }

                WClBgPlayScreen(
                    state = state,
                    onQueryChange = viewModel::updateQuery,
                    onSearch = viewModel::searchOrPlayLink,
                    onSelectTrack = { track ->
                        viewModel.playTrack(track)
                    },
                    onAddToQueue = viewModel::addToQueue,
                    onTogglePlayPause = {
                        if (state.isPlaying) {
                            youTubePlayer?.pause()
                        } else {
                            youTubePlayer?.play()
                        }
                    },
                    onNext = { onRemoteNext() },
                    onPrev = { onRemotePrev() },
                    onSeekTo = { sec -> youTubePlayer?.seekTo(sec) },
                    onToggleBackgroundMode = viewModel::toggleBackgroundPlayback,
                    playerContent = {
                        AndroidView(
                            factory = { ctx ->
                                YouTubePlayerView(ctx).apply {
                                    youTubePlayerViewRef = this
                                    layoutParams = ViewGroup.LayoutParams(
                                        ViewGroup.LayoutParams.MATCH_PARENT,
                                        ViewGroup.LayoutParams.MATCH_PARENT
                                    )
                                    enableBackgroundPlayback(true)

                                    addYouTubePlayerListener(object : AbstractYouTubePlayerListener() {
                                        override fun onReady(player: YouTubePlayer) {
                                            youTubePlayer = player
                                            viewModel.uiState.value.currentTrack?.let {
                                                player.loadVideo(it.id, 0f)
                                            }
                                        }

                                        override fun onStateChange(
                                            player: YouTubePlayer,
                                            state: PlayerConstants.PlayerState
                                        ) {
                                            when (state) {
                                                PlayerConstants.PlayerState.PLAYING ->
                                                    viewModel.setPlaying(true)
                                                PlayerConstants.PlayerState.PAUSED ->
                                                    viewModel.setPlaying(false)
                                                PlayerConstants.PlayerState.ENDED ->
                                                    onRemoteNext()
                                                else -> Unit
                                            }
                                        }

                                        override fun onCurrentSecond(
                                            player: YouTubePlayer,
                                            second: Float
                                        ) {
                                            viewModel.updateProgress(
                                                second,
                                                viewModel.uiState.value.durationSeconds
                                            )
                                        }

                                        override fun onVideoDuration(
                                            player: YouTubePlayer,
                                            duration: Float
                                        ) {
                                            viewModel.updateProgress(
                                                viewModel.uiState.value.currentSeconds,
                                                duration
                                            )
                                        }
                                    })
                                }
                            },
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(190.dp)
                                .clip(RoundedCornerShape(16.dp))
                        )
                    }
                )
            }
        }
    }

    override fun onRemotePlay() {
        runOnUiThread {
            youTubePlayer?.play()
            viewModel.setPlaying(true)
        }
    }

    override fun onRemotePause() {
        runOnUiThread {
            youTubePlayer?.pause()
            viewModel.setPlaying(false)
        }
    }

    override fun onRemoteNext() {
        runOnUiThread {
            val next = viewModel.nextTrack()
            if (next != null) {
                youTubePlayer?.loadVideo(next.id, 0f)
            }
        }
    }

    override fun onRemotePrev() {
        runOnUiThread {
            val prev = viewModel.previousTrack()
            if (prev != null) {
                youTubePlayer?.loadVideo(prev.id, 0f)
            }
        }
    }

    override fun onRemoteSeek(positionMs: Long) {
        runOnUiThread {
            youTubePlayer?.seekTo(positionMs / 1000f)
        }
    }

    override fun onDestroy() {
        youTubePlayerViewRef?.release()
        youTubePlayerViewRef = null
        if (serviceBound) {
            playbackService?.transportListener = null
            unbindService(serviceConnection)
            serviceBound = false
        }
        super.onDestroy()
    }
}

@Composable
private fun RequestNotificationPermissionOnce() {
    val context = LocalContext.current
    val launcher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { }

    LaunchedEffect(Unit) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            val granted = ContextCompat.checkSelfPermission(
                context,
                Manifest.permission.POST_NOTIFICATIONS
            ) == PackageManager.PERMISSION_GRANTED
            if (!granted) {
                launcher.launch(Manifest.permission.POST_NOTIFICATIONS)
            }
        }
    }
}

@Composable
private fun WClBgPlayScreen(
    state: PlayerUiState,
    onQueryChange: (String) -> Unit,
    onSearch: () -> Unit,
    onSelectTrack: (SongTrack) -> Unit,
    onAddToQueue: (SongTrack) -> Unit,
    onTogglePlayPause: () -> Unit,
    onNext: () -> Unit,
    onPrev: () -> Unit,
    onSeekTo: (Float) -> Unit,
    onToggleBackgroundMode: () -> Unit,
    playerContent: @Composable () -> Unit
) {
    Surface(
        modifier = Modifier.fillMaxSize(),
        color = ObsidianBg
    ) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(horizontal = 16.dp, vertical = 12.dp)
        ) {
            // Header
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = "WCl BG PLAY",
                    color = Color.White,
                    fontSize = 20.sp,
                    fontWeight = FontWeight.ExtraBold
                )
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Icon(
                        imageVector = Icons.Default.Lock,
                        contentDescription = null,
                        tint = if (state.backgroundPlaybackEnabled) CrimsonAccent else Color.Gray,
                        modifier = Modifier.size(16.dp)
                    )
                    Spacer(modifier = Modifier.width(6.dp))
                    Text(
                        text = "BG Audio",
                        color = Color(0xFFD4D4D8),
                        fontSize = 12.sp
                    )
                    Spacer(modifier = Modifier.width(6.dp))
                    Switch(
                        checked = state.backgroundPlaybackEnabled,
                        onCheckedChange = { onToggleBackgroundMode() },
                        colors = SwitchDefaults.colors(checkedTrackColor = CrimsonAccent)
                    )
                }
            }

            Spacer(modifier = Modifier.height(10.dp))

            // Search / Direct YouTube Link Input
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically
            ) {
                OutlinedTextField(
                    value = state.query,
                    onValueChange = onQueryChange,
                    modifier = Modifier.weight(1f),
                    placeholder = {
                        Text(
                            "Search song or paste YouTube link",
                            fontSize = 13.sp,
                            color = Color(0xFF71717A)
                        )
                    },
                    singleLine = true,
                    keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
                    keyboardActions = KeyboardActions(onSearch = { onSearch() }),
                    colors = OutlinedTextFieldDefaults.colors(
                        focusedBorderColor = CrimsonAccent,
                        unfocusedBorderColor = Color(0xFF27272A),
                        focusedContainerColor = StudioSurface,
                        unfocusedContainerColor = StudioSurface,
                        focusedTextColor = Color.White,
                        unfocusedTextColor = Color.White
                    ),
                    shape = RoundedCornerShape(14.dp)
                )
                Spacer(modifier = Modifier.width(8.dp))
                Button(
                    onClick = onSearch,
                    enabled = !state.isSearching && state.query.isNotBlank(),
                    colors = ButtonDefaults.buttonColors(containerColor = CrimsonAccent),
                    shape = RoundedCornerShape(14.dp),
                    contentPadding = PaddingValues(horizontal = 16.dp, vertical = 15.dp)
                ) {
                    if (state.isSearching) {
                        CircularProgressIndicator(
                            modifier = Modifier.size(18.dp),
                            color = Color.White,
                            strokeWidth = 2.dp
                        )
                    } else {
                        Icon(Icons.Default.Search, contentDescription = "Search")
                    }
                }
            }

            if (!state.apiConfigured) {
                Spacer(modifier = Modifier.height(10.dp))
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(12.dp))
                        .background(StudioSurface)
                        .padding(12.dp)
                ) {
                    Text(
                        text = "API key pending: Add YOUTUBE_API_KEY secret in GitHub Actions (or root local.properties). YouTube URLs/IDs play directly.",
                        color = Color(0xFFA1A1AA),
                        fontSize = 12.sp
                    )
                }
            }

            state.errorMessage?.let { err ->
                Spacer(modifier = Modifier.height(8.dp))
                Text(text = err, color = Color(0xFFFB7185), fontSize = 12.sp)
            }

            Spacer(modifier = Modifier.height(12.dp))

            // Embedded YouTube Player (stays active in background)
            playerContent()

            Spacer(modifier = Modifier.height(10.dp))

            // Transport + Progress Controls
            state.currentTrack?.let { track ->
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(16.dp))
                        .background(StudioSurface)
                        .padding(12.dp)
                ) {
                    Text(
                        text = track.title,
                        color = Color.White,
                        fontWeight = FontWeight.SemiBold,
                        fontSize = 14.sp,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                    Text(
                        text = track.channelTitle,
                        color = Color(0xFFA1A1AA),
                        fontSize = 12.sp,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )

                    if (state.durationSeconds > 0f) {
                        Slider(
                            value = state.currentSeconds.coerceIn(0f, state.durationSeconds),
                            onValueChange = onSeekTo,
                            valueRange = 0f..state.durationSeconds,
                            colors = SliderDefaults.colors(
                                thumbColor = Color.White,
                                activeTrackColor = CrimsonAccent
                            )
                        )
                    }

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.Center,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        IconButton(onClick = onPrev) {
                            Icon(Icons.Default.SkipPrevious, contentDescription = "Previous", tint = Color.White)
                        }
                        Spacer(modifier = Modifier.width(12.dp))
                        IconButton(
                            onClick = onTogglePlayPause,
                            modifier = Modifier
                                .size(48.dp)
                                .clip(CircleShape)
                                .background(CrimsonAccent)
                        ) {
                            Icon(
                                imageVector = if (state.isPlaying) Icons.Default.Pause else Icons.Default.PlayArrow,
                                contentDescription = if (state.isPlaying) "Pause" else "Play",
                                tint = Color.White
                            )
                        }
                        Spacer(modifier = Modifier.width(12.dp))
                        IconButton(onClick = onNext) {
                            Icon(Icons.Default.SkipNext, contentDescription = "Next", tint = Color.White)
                        }
                    }
                }
                Spacer(modifier = Modifier.height(10.dp))
            }

            // Search Results List
            LazyColumn(
                modifier = Modifier.weight(1f),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                items(state.searchResults, key = { it.id }) { track ->
                    val isSelected = state.currentTrack?.id == track.id
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(14.dp))
                            .background(if (isSelected) Color(0xFF26131A) else StudioSurface)
                            .clickable { onSelectTrack(track) }
                            .padding(10.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        AsyncImage(
                            model = track.thumbnailUrl,
                            contentDescription = track.title,
                            contentScale = ContentScale.Crop,
                            modifier = Modifier
                                .size(width = 72.dp, height = 48.dp)
                                .clip(RoundedCornerShape(8.dp))
                                .background(Color(0xFF1E2028))
                        )
                        Spacer(modifier = Modifier.width(12.dp))
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = track.title,
                                color = if (isSelected) Color(0xFFFDA4AF) else Color.White,
                                fontSize = 13.sp,
                                fontWeight = FontWeight.Medium,
                                maxLines = 2,
                                overflow = TextOverflow.Ellipsis
                            )
                            Text(
                                text = buildString {
                                    append(track.channelTitle)
                                    if (track.durationLabel.isNotBlank()) {
                                        append(" · ")
                                        append(track.durationLabel)
                                    }
                                },
                                color = Color(0xFFA1A1AA),
                                fontSize = 11.sp,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                        }
                        IconButton(onClick = { onAddToQueue(track) }) {
                            Icon(Icons.Default.Add, contentDescription = "Add to queue", tint = Color(0xFFD4D4D8))
                        }
                    }
                }
            }
        }
    }
}
