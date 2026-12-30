# Cover, YouTube and TikTok

## Cover

In 24 covers of montages with many views, most used the same plan: a weapon held up in the center, the song name very large behind it, a blurred scene, one strong color, and almost no other text. Show the user two or three versions before you finish one.

1. Ask which weapon and skin to show, or use the one with the most kills. The game shows the name of a skin when the player changes weapons.
2. Find a frame where the weapon is up and complete, for example while the player inspects or reloads it. If the clips have none, a preview video of the skin has clean frames. Name its channel in the description, and tell the user that the frame belongs to someone else.
3. Cut the weapon out. Draw a polygon by hand, improve its edge with GrabCut, and remove parts of the HUD with inpainting. Take the edge color from inside the weapon, or a line of the old background stays around it.
4. Make the background from a real scene of the montage. Crop a part without HUD, add a lens blur, then a zoom blur that grows from the center. Take most of its color away.
5. Put the song name between the background and the weapon. Continue only the outline of the letters over the weapon, so the name stays readable.
6. Add a soft dark shadow around the weapon where it covers a letter. White letters and a bright weapon run together without it.
7. Make the glow from the shape of the weapon: blur it, bend it with noise, and use one color.
8. With two weapons, move them apart so that the middle letters stay free.

Export at 1920x1080 or 1280x720. Then make it 168 px wide and look again. If the name or the weapon is not clear at that size, make it larger or remove something.

If the name is in a script such as Thai, use a font that has its letters, and look at the vowels and tone marks above and below.

## TikTok cover

TikTok accepts the same wide video as YouTube. Ask the user if they want it wide or vertical before you make a vertical version, because a vertical version is a new edit.

The profile page shows only the 3:4 center of a wide cover. On a 1920x1080 cover, that is the 810 px from x = 555 to x = 1365. A YouTube cover usually loses the ends of the name there, so make a second cover for TikTok:

1. Keep the whole name and the important part of the weapon inside the center. Leave about 30 px free on each side.
2. Put a long name on two lines, and make the weapon smaller or move it until its tip is inside.
3. Fill the sides with the background only.
4. Cut out the center and look at it alone: `ffmpeg -i cover.jpg -vf crop=810:1080 center.png`.

## Files for each platform

Render one master at the largest size, and make every other file from it. Keep the frame rate and the BT.709 colors.

- YouTube compresses every upload again. In one test at 60 fps, viewers got 3 to 5 Mbps at 1080p, 10 at 1440p and 17 at 2160p. So upload 3840x2160, also when the source clips are 1080p. YouTube recommends 53 to 68 Mbps for that size at 60 fps.
- TikTok gets 1920x1080. TikTok Studio on the web always uploads in HD, but the web player still showed one wide clip at 1024x576 and about 1 Mbps. The cause is not known, so do not promise the user 1080p there.
- For a chat app, ask for the size limit first, because it depends on the app and the plan. Set the bitrate from it: the limit in megabits divided by the seconds, minus the sound and 5%. Use two passes.

After the video is public, `yt-dlp -F <link>` lists the sizes that viewers get. It cannot read a private or scheduled video. Tell the user what you measured.

## Upload to YouTube

Upload only when the user asks for it in that message.

1. Write the title with the game and the song. In the description, credit the original song and artist, the person who edited the song, and the source of each picture on the cover. Name every kind of work that the user did, such as video edit, audio edit, animation and effects. If part of the sound comes from an edit by an unknown person, call it an audio edit and not a remix.
2. Upload as Private, and wait until the copyright check ends. Tell the user about each claim. A claim can also come later.
3. A custom thumbnail needs a channel with a verified phone number. Only the user can verify it.
4. Ask the user about paid promotion and AI use. Do not guess these answers.
5. Tell the user if the names of other players are visible in the kill feed.
6. Make the video Public only when the user says so. Then open the link without a login, and make sure that it plays.
7. To publish later, finish the details and the copyright check first, and then choose Schedule. Set the date before the time, and look at the time zone. Load the page again, and make sure that the date, the time and the description are still there.

## Upload to TikTok

Upload only when the user asks for it in that message.

1. Use the wide file and the TikTok cover. The caption holds the game, the song, its artist and a few hashtags.
2. Wait for the music copyright check and the content check on the upload page. If one reports a problem, tell the user before you post.
3. Read the caption again before you post. The caption field can lose or repeat letters when a tool types into it, above all in scripts such as Thai. If that happens, paste the text instead.
4. To publish later, choose Schedule in TikTok Studio on the web. The page starts on "Now", and then the button posts at once. Read the date and the time again before you press it. After that, make sure that the video is in the list of posts with that time.
5. After you post, TikTok can show "Content under review" and "Only me" for a few minutes. Wait until it shows the audience that the user chose, then open the link without a login.
