# Pong JS Game
A retro, pixel-art pong game made in plain JavaScript — no build step, no dependencies. Open `index.html` in a browser to play.

## Features
- Start screen with an attract-mode demo running behind it
- 1 player vs CPU (Easy / Normal / Hard) or 2 players on one keyboard
- Choose the match length: first to 3, 5, 7 or 11
- Ball speeds up with every hit, and where it hits the paddle sets the angle
- Rally counter with a saved high score (`HI`)
- Day/night cycle: every 10-hit rally flips the colours (or press `N`)
- Chiptune sound effects (press `M` to mute)
- Touch / mouse drag support
- Settings and high score are saved in `localStorage`

## Controls
| Action | Keys |
| --- | --- |
| Menu: select / change | `↑` `↓` / `←` `→` (or `W` `S` / `A` `D`) |
| Start match | `Enter` / `Space` (or `1` / `2` for a quick start) |
| Player 1 (left) | `W` / `S` — in 1P mode the arrow keys work too |
| Player 2 (right) | `Arrow Up` / `Arrow Down` |
| Pause / resume | `P` (or `Esc`) |
| Quit to menu | `Esc` while paused or on the game-over screen |
| Toggle sound | `M` |
| Toggle night mode | `N` |
