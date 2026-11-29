package com.wclbg.app.data

import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import com.google.gson.annotations.SerializedName
import com.wclbg.app.BuildConfig
import com.wclbg.app.model.SongTrack
import okhttp3.Interceptor
import okhttp3.OkHttpClient
import retrofit2.HttpException
import retrofit2.Retrofit
import retrofit2.converter.gson.GsonConverterFactory
import retrofit2.http.GET
import retrofit2.http.Query
import java.security.MessageDigest

interface YouTubeRestApi {
    @GET("youtube/v3/search")
    suspend fun searchVideos(
        @Query("part") part: String = "snippet",
        @Query("type") type: String = "video",
        @Query("videoEmbeddable") videoEmbeddable: String = "true",
        @Query("maxResults") maxResults: Int = 20,
        @Query("q") query: String,
        @Query("key") apiKey: String
    ): YouTubeSearchResponse

    @GET("youtube/v3/videos")
    suspend fun getVideoDetails(
        @Query("part") part: String = "contentDetails,status",
        @Query("id") ids: String,
        @Query("key") apiKey: String
    ): YouTubeVideoDetailsResponse
}

data class YouTubeSearchResponse(
    @SerializedName("items") val items: List<YouTubeSearchItem> = emptyList()
)

data class YouTubeSearchItem(
    @SerializedName("id") val id: YouTubeVideoId? = null,
    @SerializedName("snippet") val snippet: YouTubeSnippet? = null
)

data class YouTubeVideoId(
    @SerializedName("videoId") val videoId: String? = null
)

data class YouTubeSnippet(
    @SerializedName("title") val title: String? = null,
    @SerializedName("channelTitle") val channelTitle: String? = null,
    @SerializedName("thumbnails") val thumbnails: YouTubeThumbnails? = null
)

data class YouTubeThumbnails(
    @SerializedName("high") val high: YouTubeThumbnail? = null,
    @SerializedName("medium") val medium: YouTubeThumbnail? = null,
    @SerializedName("default") val defaultThumb: YouTubeThumbnail? = null
)

data class YouTubeThumbnail(
    @SerializedName("url") val url: String? = null
)

data class YouTubeVideoDetailsResponse(
    @SerializedName("items") val items: List<YouTubeVideoDetailItem> = emptyList()
)

data class YouTubeVideoDetailItem(
    @SerializedName("id") val id: String = "",
    @SerializedName("contentDetails") val contentDetails: YouTubeContentDetails? = null,
    @SerializedName("status") val status: YouTubeVideoStatus? = null
)

data class YouTubeContentDetails(
    @SerializedName("duration") val duration: String? = null
)

data class YouTubeVideoStatus(
    @SerializedName("embeddable") val embeddable: Boolean? = null
)

class YouTubeRepository(context: Context) {

    private val api: YouTubeRestApi

    init {
        val packageName = context.packageName
        val certSha1 = getSigningSha1Hex(context)

        val androidHeaderInterceptor = Interceptor { chain ->
            val requestBuilder = chain.request().newBuilder()
                .addHeader("X-Android-Package", packageName)
            if (!certSha1.isNullOrBlank()) {
                requestBuilder.addHeader("X-Android-Cert", certSha1)
            }
            chain.proceed(requestBuilder.build())
        }

        val okHttp = OkHttpClient.Builder()
            .addInterceptor(androidHeaderInterceptor)
            .build()

        api = Retrofit.Builder()
            .baseUrl("https://www.googleapis.com/")
            .client(okHttp)
            .addConverterFactory(GsonConverterFactory.create())
            .build()
            .create(YouTubeRestApi::class.java)
    }

    fun isApiKeyConfigured(): Boolean =
        BuildConfig.YOUTUBE_API_KEY.isNotBlank() &&
            BuildConfig.YOUTUBE_API_KEY != "YOUR_YOUTUBE_V3_API_KEY_HERE"

    suspend fun searchSongs(query: String): Result<List<SongTrack>> {
        val key = BuildConfig.YOUTUBE_API_KEY.trim()
        if (!isApiKeyConfigured()) {
            return Result.failure(
                IllegalStateException("YOUTUBE_API_KEY is not configured in GitHub Secrets or local.properties")
            )
        }
        return try {
            val response = api.searchVideos(query = query.trim(), apiKey = key)
            val ids = response.items.mapNotNull { it.id?.videoId }
            if (ids.isEmpty()) return Result.success(emptyList())

            val detailsMap = runCatching {
                api.getVideoDetails(ids = ids.joinToString(","), apiKey = key).items.associateBy { it.id }
            }.getOrDefault(emptyMap())

            val tracks = response.items.mapNotNull { item ->
                val videoId = item.id?.videoId ?: return@mapNotNull null
                val detail = detailsMap[videoId]
                if (detail?.status?.embeddable == false) return@mapNotNull null

                val parsedDur = parseIsoDuration(detail?.contentDetails?.duration.orEmpty())
                val thumb = item.snippet?.thumbnails?.high?.url
                    ?: item.snippet?.thumbnails?.medium?.url
                    ?: item.snippet?.thumbnails?.defaultThumb?.url
                    ?: "https://i.ytimg.com/vi/$videoId/hqdefault.jpg"

                SongTrack(
                    id = videoId,
                    title = decodeHtml(item.snippet?.title ?: "Untitled Track"),
                    channelTitle = decodeHtml(item.snippet?.channelTitle ?: "YouTube"),
                    thumbnailUrl = thumb,
                    durationLabel = parsedDur.first,
                    durationSeconds = parsedDur.second
                )
            }
            Result.success(tracks)
        } catch (e: HttpException) {
            val rawErr = runCatching { e.response()?.errorBody()?.string() }.getOrNull().orEmpty()
            val cleanMsg = Regex("\"message\"\\s*:\\s*\"([^\"]+)\"").find(rawErr)?.groupValues?.get(1)
                ?: "YouTube API HTTP ${e.code()}"
            Result.failure(IllegalStateException(cleanMsg))
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    companion object {
        fun extractVideoId(input: String): String? {
            val trimmed = input.trim()
            val idRegex = Regex("^[A-Za-z0-9_-]{11}$")
            if (idRegex.matches(trimmed)) return trimmed

            val watchMatch = Regex("[?&]v=([A-Za-z0-9_-]{11})").find(trimmed)
            if (watchMatch != null) return watchMatch.groupValues[1]

            val shortMatch = Regex("youtu\\.be/([A-Za-z0-9_-]{11})").find(trimmed)
            if (shortMatch != null) return shortMatch.groupValues[1]

            val pathMatch = Regex("/(?:shorts|embed|live)/([A-Za-z0-9_-]{11})").find(trimmed)
            return pathMatch?.groupValues?.get(1)
        }

        private fun getSigningSha1Hex(context: Context): String? {
            return try {
                val pm = context.packageManager
                val signatures = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                    val info = pm.getPackageInfo(
                        context.packageName,
                        PackageManager.GET_SIGNING_CERTIFICATES
                    )
                    info.signingInfo?.apkContentsSigners
                } else {
                    @Suppress("DEPRECATION")
                    pm.getPackageInfo(context.packageName, PackageManager.GET_SIGNATURES).signatures
                }
                val certBytes = signatures?.firstOrNull()?.toByteArray() ?: return null
                val digest = MessageDigest.getInstance("SHA-1").digest(certBytes)
                digest.joinToString("") { "%02X".format(it) }
            } catch (_: Exception) {
                null
            }
        }

        private fun parseIsoDuration(iso: String): Pair<String, Long> {
            val match = Regex("PT(?:(\\d+)H)?(?:(\\d+)M)?(?:(\\d+)S)?").find(iso)
                ?: return "" to 0L
            val h = match.groupValues[1].toLongOrNull() ?: 0L
            val m = match.groupValues[2].toLongOrNull() ?: 0L
            val s = match.groupValues[3].toLongOrNull() ?: 0L
            val total = h * 3600 + m * 60 + s
            val label = if (h > 0) {
                "%d:%02d:%02d".format(h, m, s)
            } else {
                "%d:%02d".format(m, s)
            }
            return label to total
        }

        private fun decodeHtml(raw: String): String = raw
            .replace("&amp;", "&")
            .replace("&lt;", "<")
            .replace("&gt;", ">")
            .replace("&quot;", "\"")
            .replace("&#39;", "'")
            .replace("&#x27;", "'")
    }
}
