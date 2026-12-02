# Render Safely on a Small Machine

A local Remotion render can fill all RAM and freeze a laptop desktop. Use these rules on any machine with 16 GB of RAM or less, or on any machine that the user works on during the render. Checked against Remotion v4.0.5xx docs, late 2026.

## Contents

1. What uses memory
2. Rules for every local render
3. Memory cap per OS
4. Real video clips
5. Clean up leftovers

## 1. What uses memory

- Chrome tabs. `--concurrency` is the number of browser tabs that render frames in parallel. The default is half of the CPU threads, capped at 8. A 16-thread laptop opens 8 tabs. Each tab holds a full copy of the page.
- Video frame caches. `<OffthreadVideo>` keeps a frame cache. `<Video>` and `<Audio>` from `@remotion/media` keep a decoded media cache. By default, each cache takes up to half of the free system memory at render start.
- Encoding. ffmpeg encodes while Chrome still renders frames (parallel encoding). This also uses memory.
- Studio. `npx remotion studio` runs its own browser and bundler next to the render.
- WebGL. `--gl=angle` renders on the GPU. Use it only for compositions with WebGL (Three.js, Skia, canvas 3D). The default `null` lets Chrome decide.

## 2. Rules for every local render

1. Run one render at a time. Stop Studio before you render.
2. Set concurrency to 2 in `remotion.config.ts`:

   ```ts
   import { Config } from '@remotion/cli/config';

   Config.setConcurrency(2);
   ```

   On the CLI, pass `--concurrency=2`. In `renderMedia()`, pass `concurrency: 2`, because the config file has no effect on SSR APIs. Do not use a percentage such as `50%` on a small machine. A percentage grows with the CPU count, not with the RAM.

3. Render one composition per command. Do not chain a silent render, a full render and an audio mix in one background job. If one step fails, the next step starts while memory is still full.
4. Run every render under a memory cap (§3). If the cap stops the render, tell the user. Do not raise the cap or the concurrency without asking.
5. To tune concurrency, benchmark one composition on a short range under the same cap: `npx remotion benchmark --concurrencies=1,2,3 --frames=0-90 --runs=1`. The benchmark makes real renders, 3 runs per value by default.
6. If memory is still too high, add `--disallow-parallel-encoding`. The render is slower, but it renders and encodes in turn instead of at the same time.

## 3. Memory cap per OS

Linux with systemd:

```bash
systemd-run --user --scope -p MemoryMax=3G -p MemorySwapMax=0 \
  npx remotion render Promo out/promo.mp4 --concurrency=2
```

- `--scope` runs the command in the current shell, in its own cgroup. The command finishes before the prompt returns.
- `MemoryMax=` is a hard limit. When the processes in the scope cannot stay under it, the kernel OOM killer runs inside the scope only. The desktop stays alive.
- `MemorySwapMax=0` stops the scope from using swap. Without it, the render pushes the desktop into swap and the machine freezes before the cap takes effect.
- The user manager needs the memory controller. Check it: `cat /sys/fs/cgroup/user.slice/user-$(id -u).slice/user@$(id -u).service/cgroup.controllers` prints `memory`. If `memory` is missing, the cap does nothing.
- `systemd-oomd` is a separate userspace killer. It acts on memory pressure for units that have `ManagedOOMMemoryPressure=kill` or `ManagedOOMSwap=kill`, and it kills a whole cgroup. Some distributions turn it on. Check with `oomctl`. It is a backup, not a cap per render.

macOS: there is no built-in command that caps the memory of one command. `ulimit -m` and `ulimit -v` do not limit resident memory. `setrlimit` accepts these limits, but macOS does not enforce them. Use the rules in §2, keep the concurrency at 1 or 2, set the cache sizes from §4, and watch Activity Monitor during the render.

Windows: there is no built-in command either. The OS feature is a Job Object with a job memory limit (`JOBOBJECT_EXTENDED_LIMIT_INFORMATION`). It is an API, so it needs a third-party tool or a small program. If `systemd=true` is set under `[boot]` in `/etc/wsl.conf`, the Linux command works inside WSL 2. By default, the WSL 2 VM takes up to half of the Windows memory. Set a lower limit with `memory=` under `[wsl2]` in `.wslconfig`. Without a cap, use the rules in §2 and watch Task Manager.

## 4. Real video clips

Real footage fills the frame cache fast. Lower the concurrency and set the cache size:

```bash
systemd-run --user --scope -p MemoryMax=3G -p MemorySwapMax=0 \
  npx remotion render Promo out/promo.mp4 --concurrency=1 \
  --offthreadvideo-cache-size-in-bytes=268435456
```

- `268435456` is 256 MiB. One real-video render with these values peaked at 2.9 GB.
- For `<Video>` and `<Audio>` from `@remotion/media`, the flag is `--media-cache-size-in-bytes` (v4.0.352 and later). It sets a budget for decoded media. It is not a limit on total memory.
- `<OffthreadVideo>` starts 2 extraction threads by default (`--offthreadvideo-video-threads`). Do not raise it on a small machine.
- `--log=verbose` prints the cache size in use.

## 5. Clean up leftovers

A killed render can leave `ffmpeg` and `chrome-headless-shell` processes. Stop them before the next render. List first, then stop only what the list shows.

Linux:

```bash
pgrep -a -x ffmpeg
pgrep -af chrome-headless-shell
pkill -x ffmpeg
kill <pid>        # each chrome-headless-shell PID from the list
```

Never use `pkill -f`. It matches the full command line, so it also kills the shell, the editor or the agent that has the name in its arguments. Linux matches `-x` against a process name of at most 15 characters. `chrome-headless-shell` is longer, so `pkill -x chrome-headless-shell` finds nothing. Stop it by PID.

macOS: `pgrep -lf chrome-headless-shell` and `pgrep -lx ffmpeg` list the processes. Stop each one with `kill <pid>`.

Windows: `tasklist /FI "IMAGENAME eq ffmpeg.exe"` and `tasklist /FI "IMAGENAME eq chrome-headless-shell.exe"` list the processes. `taskkill /PID <pid> /F` stops one.

If other apps run their own ffmpeg, stop only the PIDs that started with the render.

## Sources

- Remotion CLI render flags: <https://www.remotion.dev/docs/cli/render>
- Remotion config file: <https://www.remotion.dev/docs/config>
- `renderMedia()` defaults (concurrency, caches): <https://www.remotion.dev/docs/renderer/render-media>
- Remotion benchmark: <https://www.remotion.dev/docs/cli/benchmark>
- Remotion performance: <https://www.remotion.dev/docs/performance>
- systemd resource control (`MemoryMax=`, `MemorySwapMax=`): <https://www.freedesktop.org/software/systemd/man/latest/systemd.resource-control.html>
- systemd-run: <https://www.freedesktop.org/software/systemd/man/latest/systemd-run.html>
- systemd-oomd: <https://www.freedesktop.org/software/systemd/man/latest/systemd-oomd.service.html>
- pgrep, 15-character name limit: <https://man7.org/linux/man-pages/man1/pgrep.1.html>
- setrlimit, `RLIMIT_RSS` not enforced on Linux: <https://man7.org/linux/man-pages/man2/setrlimit.2.html>
- Windows Job Objects: <https://learn.microsoft.com/en-us/windows/win32/procthread/job-objects>
- WSL config (`memory=`): <https://learn.microsoft.com/en-us/windows/wsl/wsl-config>
