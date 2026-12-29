# Effects that belong to the scene

This page covers three effects that the user approved in one velocity edit: words painted on a wall, fire around a spinning knife, and a burst on the drop. Each one failed first, and the reason is written next to the fix. Import NumPy as `np` and OpenCV as `cv2`.

## Contents

- [Before you build one](#before-you-build-one)
- [Words on a wall](#words-on-a-wall)
- [A blade that spins](#a-blade-that-spins)
- [The burst on the drop](#the-burst-on-the-drop)

## Before you build one

- The user often saw an effect in another video and does not know its name. Watch some of those videos, and offer a few stills made from the user's own frames. One still shows the strength of an effect faster than a render does.
- Go stronger than feels right in the first still. A thin glowing edge was too weak, and flames with a trail of light and sparks passed.
- Use an effect on one to three moments. Everywhere, it stops being special.
- Measure the motion too: print how far each tracked corner moves from frame to frame. You see only stills, so ask the user whether it looks steady.

## Words on a wall

Letters that are drawn over the finished video float, even when they follow the wall closely. Paint them on the real source frames instead, before RIFE makes the frames between. Then the letters move, blur and slow down exactly as the wall does.

1. Choose a wall that stays in view for about a second and is mostly plain. Ask the user which wall, or show a still with the place marked.
2. Get the time of each sung word. Run at least two speech models on the separated voice, and write only the words on which they agree. Ask the user what they hear. Show each word when it is sung. The user kept the line that appeared with the voice, and took out a title at the start of the video.
3. Follow the wall through the real frames.
4. Make a mask of everything in front of the wall: the map, the gun, a pillar, a person. The words go behind it.
5. Paint the words so that the light, dirt and gaps of the wall stay visible in them.
6. If the scene turns gray, protect the color of the paint. A bright word in a dark, gray scene looks good just before a drop.

To follow the wall, straighten its part of one clear frame and fit that patch to every other frame. This holds better than single points on a plain wall. The mask `free` belongs to the frame, not to the patch. If the wall moves more than `pad` pixels of the patch between two frames, make `pad` larger:

```python
def follow(frames, quad, ref, free, size=(300, 200), pad=60):
    """frames: gray pictures. quad: the 4 corners of the wall in frames[ref], clockwise from the top left. free: per frame, 255 where nothing covers the wall. Returns the corners per frame, and how well each one fits (1 is perfect)."""
    w, h = size
    box = np.float32([[0, 0], [w, 0], [w, h], [0, h]])
    soft = lambda x, s: cv2.GaussianBlur(x.astype(np.float32), (0, 0), s) - cv2.GaussianBlur(x.astype(np.float32), (0, 0), 40)  # detail only, not light
    move = lambda x, y: np.float32([[1, 0, x], [0, 1, y], [0, 0, 1]])
    def plain(x, m):  # what covers the wall becomes a smooth surface, or its edges pull the fit away
        x, m, wide = x.astype(np.float32), (m > 0).astype(np.float32), lambda y: cv2.GaussianBlur(y, (0, 0), 40)
        return np.where(m > 0, x, wide(x * m) / np.maximum(wide(m), 1e-3))

    frames = [plain(x, m) for x, m in zip(frames, free)]
    H = {ref: cv2.getPerspectiveTransform(box, np.float32(quad)).astype(np.float32)}
    patch = cv2.warpPerspective(frames[ref], H[ref], size, flags=cv2.INTER_LINEAR | cv2.WARP_INVERSE_MAP)
    fit = {ref: 1.0}
    for way in (range(ref + 1, len(frames)), range(ref - 1, -1, -1)):
        for i in way:
            m = H[i - way.step]
            wide = cv2.warpPerspective(frames[i], m @ move(-pad, -pad), (w + 2 * pad, h + 2 * pad), flags=cv2.INTER_LINEAR | cv2.WARP_INVERSE_MAP)
            x, y = cv2.minMaxLoc(cv2.matchTemplate(wide, patch, cv2.TM_CCOEFF_NORMED))[3]
            m = m @ move(x - pad, y - pad)  # a rough place first, because the fine fit only finds what is near
            try:
                for s in (4, 2, 1):  # blurred first, so a fast turn does not lose it
                    stop = (cv2.TERM_CRITERIA_EPS | cv2.TERM_CRITERIA_COUNT, 60, 1e-5)
                    fit[i], m = cv2.findTransformECC(soft(patch, s), soft(frames[i], s), m, cv2.MOTION_HOMOGRAPHY, stop, free[i], 1)
            except cv2.error:
                fit[i] = 0.0
            H[i] = m
    corners = [cv2.perspectiveTransform(box[None], H[i])[0] for i in range(len(frames))]
    return np.array(corners), [fit[i] for i in range(len(frames))]
```

Do not show the words in frames that fit below about 0.85. If the wall is seen from a steep angle or has too little detail, solve for the camera instead: shooter cameras do not roll and have a fixed field of view (103 degrees wide in Valorant), so only turn, tilt and place are unknown. To judge either method, warp the wall of every frame back to one view and put the results side by side. The wall must not move.

```python
def paint(frame, word, quad, free, color=(205, 48, 255)):
    """word: letters, 0 to 1, flat. quad: where they go. free: 0 to 1, 0 where something is in front. color: BGR."""
    H, W = frame.shape[:2]
    h, w = word.shape
    k = max(1.0, w / np.linalg.norm(np.subtract(quad[1], quad[0])) / 1.6)  # shrink first, or thin edges flicker
    word = cv2.resize(cv2.GaussianBlur(word, (0, 0), 0.42 * k), None, fx=1 / k, fy=1 / k, interpolation=cv2.INTER_AREA)
    h, w = word.shape
    M = cv2.getPerspectiveTransform(np.float32([[0, 0], [w, 0], [w, h], [0, h]]), np.float32(quad))
    on = np.clip(cv2.warpPerspective(word, M, (W, H)), 0, 1) * free
    light = cv2.GaussianBlur(frame.astype(np.float32) @ np.float32([0.0722, 0.7152, 0.2126]), (0, 0), 0.8)
    area = on > 0.5
    base = max(float(np.median(light[area])) if area.any() else 90.0, 1.0)
    shade = np.clip(light / base, 0.7, 1.6) ** 0.8 * np.clip(base / 150, 0.35, 1)  # the wall's own light, but no letter gets lost in a dark part
    ink = np.float32(color) * shade[..., None]
    return np.clip(frame * (1 - 0.95 * on[..., None]) + ink * 0.95 * on[..., None], 0, 255).astype(np.uint8)
```

On a dark wall, make the paint glow: a higher brightness, plus a little blurred light on the wall around it. Too much of that light drowns the letters. Roughen the edges of the letters slightly, like a stencil.

Look at the result at full size. No letter may cross the edge of the wall, and a handle or a post must not make one unreadable.

## A blade that spins

RIFE loses a blade that turns far between two frames. With 60 degrees per frame, it disappeared in 13 of about 18 pairs.

1. Cut the knife out of every real frame. A tool such as SAM 2 makes most of the masks. Look at each one, and trace the bad ones by hand.
2. Fill the hole from its surroundings, and let RIFE make only the empty room.
3. For each frame, store the place of the guard, the angle of the blade (unwrapped, so it never jumps by a full turn), and its length and width. Put a cubic spline through them.
4. For each output frame, take the nearer real knife, and move it as one solid piece to the place that the spline gives. Never mix two knives, and use no motion blur, because both show the knife twice.

The same places drive the fire: a bright thin line on the edge, flames from climbing noise that start at the mask, a ribbon of light through the last 0.07 s of the blade, and sparks where the blade is fast. Darken the room to about half while the fire burns, and let the knife light the hand. A blade that rests must leave no ribbon.

## The burst on the drop

A ring that grows looks cheap and stiff. So does a ball with a clean edge, even when it is full of detail. Make the front a few long tongues with deep gaps between them, and give each layer its own speed:

```python
def tongues(angle, radius, age, noise, reach=1750):
    """angle: 0 to 1 around the center. radius: pixels at 1920 wide. age: seconds since the drop. noise: a square, 0 to 1, that repeats without a seam. Returns how bright the energy is, 0 to 1."""
    n = noise.shape[0]
    at = lambda k, y: cv2.remap(noise, (angle * k * n % n).astype(np.float32), (y * n % n).astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_WRAP)
    ease = lambda a, b, x: (lambda u: u * u * (3 - 2 * u))(np.clip((x - a) / (b - a), 0, 1))
    arm = ease(0.36, 0.68, at(3, np.full_like(radius, 0.13 + age * 0.12)))
    front = (reach * (1 - np.exp(-2.9 * age)) + 40) * (0.42 + 1.05 * arm)
    thread = (1 - np.abs(2 * at(2, np.log(radius + 1) * 0.33 - age * 0.5) - 1)) ** 5
    behind = np.exp(-np.maximum(front - radius, 0) / (900 * (0.35 + age)))
    return thread * behind * ease(front + 14, front - 60 - 900 * age, radius) * (0.3 + 0.9 * arm) * max(0.0, 1 - age / 0.75)
```

Add these layers around it:

- The air bends at the front for about 0.6 s, and red, green and blue bend by slightly different amounts. Use a smooth front here, because a torn one makes every straight edge jagged.
- Bright parts of the picture and of the energy are pulled out from the center as rays for 0.4 s.
- A few hundred sparks with very different speeds and lives slow down in the air. Most are thin, and few are large.
- Colored haze stays after the front is gone.

Put the center on the enemy or the crosshair, not always in the middle. Look at every third frame of the first half second on one sheet. If you can see a circle in any of them, it is not finished.
