package com.wclbg.app.model

data class SongTrack(
    val id: String,
    val title: String,
    val channelTitle: String,
    val thumbnailUrl: String,
    val durationLabel: String = "",
    val durationSeconds: Long = 0L
)
