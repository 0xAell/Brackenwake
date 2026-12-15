# How a settlement becomes a place

[Mrsirrr’s *RimWorld | ASMR | No Commentary | Part 1*](https://www.youtube.com/watch?v=a-erI3bZ_P0), published 22 February 2023.

**The strongest example spans sixteen minutes.** At [05:09:25](https://youtu.be/a-erI3bZ_P0?t=18565) the player chooses a wall material. A 21-cell green line previews a wall. Within 15 seconds, white outlines enclose a room and a selected segment shows the missing materials. At [05:18:38](https://youtu.be/a-erI3bZ_P0?t=19118) the room is partly built. By [05:25:38](https://youtu.be/a-erI3bZ_P0?t=19538) it has eight beds and a game table. The same landmark lets the player check progress after working elsewhere.

**A change that takes one frame.** At 05:25:43.833 six green beds are selected beside two purple guest beds. At 05:25:43.850 all six have turned purple. Their selection remains visible and the panel now identifies them as guest beds. These are consecutive frames 1,172,630 and 1,172,631 in the 60 fps version, counting from zero. The 30 fps version first shows the change at 05:25:43.866. Let construction take time while confirming an assignment immediately.

## Other moments worth studying

| Source time | Visible action | Design implication |
|---|---|---|
| [00:01:55–00:02:21](https://youtu.be/a-erI3bZ_P0?t=115) | A mining preview shrinks from 13 cells to 12, then 7. A rectangular selection displays dimensions and a cell count. The markings dim after confirmation and remain visible as the camera pulls back. | Show cost and extent during a drag. Distinguish preview, queued work and completed work. |
| [00:39:10–00:39:38](https://youtu.be/a-erI3bZ_P0?t=2350) | Warm light marks a spot by the wall. A panel shows one resident’s sleep, food, recreation and mood while the surroundings remain visible. | Keep landmarks recognizable at night and let players inspect a person in place. |
| [01:40:48–01:40:55](https://youtu.be/a-erI3bZ_P0?t=6048) | A rescue alert, occupied beds and a contextual action menu appear together. | Put a relevant response within reach of the person who needs help. |
| [02:11:40–02:11:53](https://youtu.be/a-erI3bZ_P0?t=7900) | At 02:11:45.083 the hourly schedule replaces numbered priorities, leaving the map and roster in place. | Separate who handles a task from when they are available. |
| [03:20:10–03:20:31](https://youtu.be/a-erI3bZ_P0?t=12010) and [04:40:27](https://youtu.be/a-erI3bZ_P0?t=16827) | Selecting a power conduit reveals blue routes. Later the player checks a battery plan in a small extension. | Show connected equipment together while editing a network. |
| [06:16:10–06:16:29](https://youtu.be/a-erI3bZ_P0?t=22570) | A trade window displays both inventories, prices and editable quantities before confirmation. | Let the player see the net exchange before accepting it. |
| [07:06:29–07:06:46](https://youtu.be/a-erI3bZ_P0?t=25589) | The player returns to the guest room and reads social relationships while visitors sleep. | Let a familiar place reveal how people’s lives have changed. |
| [08:34:40–08:36:30](https://youtu.be/a-erI3bZ_P0?t=30880) and [08:45:55–08:46:30](https://youtu.be/a-erI3bZ_P0?t=31555) | A wide view holds through dusk as residents cross the clearing. Later the player inspects a bedside health panel during childbirth. At 08:46:20.550 a newborn appears in an attendant’s arms, a message announces the birth and four portraits become five in the same frame. | Support both patient observation and close attention to individual events. |

## What the two scans cover

I decoded every frame of both video-only streams. Both cover the same **8 h 59 min 56.150 s** recording, so the frame counts overlap.

| YouTube version | Frames decoded | Consecutive pairs | Final frame time | Median change | 95th percentile |
|---|---:|---:|---|---:|---:|
| [1280 × 720 at 60 fps](frame_minutes_60.csv) | 1,943,769 | 1,943,768 | 08:59:56.133 | 0.021 | 1.482 |
| [640 × 360 at 30 fps](frame_minutes.csv) | 971,884 | 971,883 | 08:59:56.100 | 0.045 | 2.850 |

Each measurement averages the absolute brightness change over all pixels in two consecutive 160 × 90 grayscale images on a 0–255 scale. During [110 seconds at dusk](https://youtu.be/a-erI3bZ_P0?t=30880) the 60 fps pass measured 6,600 pairs with a median change of 0.013. The guest-bed change scored 1.28. The largest change in both scans came from a planet-loading screen first visible at [07:28:23.650](https://youtu.be/a-erI3bZ_P0?t=26903) in the 60 fps version. It scored 48.75 at 60 fps and 48.54 at 30 fps. A small visual change can carry a major decision.

**Timing checks.** Both scans begin at zero. Every decoded presentation time matched the independently read video packet times sorted into display order. The [60 fps record](scan_60.json) shows 256 ticks per frame on a 15,360 Hz clock. The [30 fps record](scan.json) shows 647,922 gaps of 33 ms and 323,961 of 34 ms. The minute tables assign each pair to the minute of its second frame. Time labels round to milliseconds.

**Scope.** The full passes measured image changes automatically. I visually reviewed 3,241 public previews, selected excerpts and individual adjacent frames. I did not identify every player action or analyze audio.
