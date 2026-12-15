# How a settlement becomes a place

[Mrsirrr’s *RimWorld | ASMR | No Commentary | Part 1*](https://www.youtube.com/watch?v=a-erI3bZ_P0), published 22 February 2023.

**The strongest example spans sixteen minutes.** At [05:09:25](https://youtu.be/a-erI3bZ_P0?t=18565) the player chooses a wall material. A 21-cell green line previews a wall. Within 15 seconds, white outlines enclose a room and a selected segment shows the missing materials. At [05:18:38](https://youtu.be/a-erI3bZ_P0?t=19118) the room is partly built. By [05:25:38](https://youtu.be/a-erI3bZ_P0?t=19538) it has eight beds and a game table. The same landmark lets the player check progress after working elsewhere.

The last change takes one displayed frame. At **05:25:43.833** six green beds are selected beside two purple guest beds. At **05:25:43.866** all six have turned purple, their selection remains visible, and the panel identifies them as guest beds. Those are consecutive frames 586,315 and 586,316, counting from zero. The design lesson is to let construction take time while confirming a change of assignment immediately.

## Other moments worth studying

| Source time | Visible action | Design implication |
|---|---|---|
| [00:01:55–00:02:21](https://youtu.be/a-erI3bZ_P0?t=115) | A mining preview shrinks from 13 cells to 12, then 7. A rectangular selection displays dimensions and a cell count. The markings dim after confirmation and remain visible as the camera pulls back. | Show cost and extent during a drag. Distinguish preview, queued work and completed work. |
| [00:39:10–00:39:38](https://youtu.be/a-erI3bZ_P0?t=2350) | Warm light marks a spot by the wall. A panel shows one resident’s sleep, food, recreation and mood while the surroundings remain visible. | Keep landmarks recognizable at night and let players inspect a person in place. |
| [01:40:48–01:40:55](https://youtu.be/a-erI3bZ_P0?t=6048) | A rescue alert, occupied beds and a contextual action menu appear together. | Put a relevant response within reach of the person who needs help. |
| [02:11:40–02:11:53](https://youtu.be/a-erI3bZ_P0?t=7900) | The player checks numbered work priorities, then a color-coded hourly schedule. | Separate who handles a task from when they are available. |
| [03:20:10–03:20:31](https://youtu.be/a-erI3bZ_P0?t=12010) and [04:40:27](https://youtu.be/a-erI3bZ_P0?t=16827) | Selecting a power conduit reveals blue routes. Later the player checks a battery plan in a small extension. | Show connected equipment together while editing a network. |
| [06:16:10–06:16:29](https://youtu.be/a-erI3bZ_P0?t=22570) | A trade window displays both inventories, prices and editable quantities before confirmation. | Let the player see the net exchange before accepting it. |
| [07:06:29–07:06:46](https://youtu.be/a-erI3bZ_P0?t=25589) | The player returns to the guest room and reads social relationships while visitors sleep. | Let a familiar place reveal how people’s lives have changed. |
| [08:34:40–08:36:30](https://youtu.be/a-erI3bZ_P0?t=30880) and [08:45:55–08:46:30](https://youtu.be/a-erI3bZ_P0?t=31555) | A wide view holds through dusk as residents cross the clearing. Later the player inspects a bedside health panel during childbirth. A newborn appears and the portrait row grows. | Support both patient observation and close attention to individual events. |

## What the frame scan covers

I decoded **all 971,884 frames** of YouTube’s 640 × 360, 30 fps VP9 video-only stream (format 243). The container duration is 08:59:56.150. An independent packet count matched the frame count. Every presentation timestamp survived decoding unchanged. The first is 00:00:00.000 and the last is 08:59:56.100. The intervals comprise 647,922 steps of 33 ms and 323,961 of 34 ms.

I measured all **971,883 consecutive pairs** after bilinear reduction to 160 × 90 grayscale. For each pixel I took the absolute brightness change on a 0–255 scale, then averaged over the frame. The median was 0.045 and the 95th percentile was 2.850. The largest change, 48.54 at [07:28:23.666](https://youtu.be/a-erI3bZ_P0?t=26903), came from a planet-loading screen. For comparison, the guest-bed change scored just 1.41. Small visual changes can carry a major decision.

[Minute-by-minute measurements](frame_minutes.csv) include frame ranges, pair counts and peaks for 540 minutes. Each pair belongs to the minute of its second frame. The final minute is partial. The visual review used 3,241 public previews, selected excerpts at source resolution and individual adjacent frames. The whole-stream pass measured image changes automatically. It did not identify every action, inspect a separate 60 fps rendition or analyze audio.
