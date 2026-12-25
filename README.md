<img src="frontend/public/club.png" alt="Logo of The Robotronics Club" width="96" align="right">

# RoboLearn

**A project of [The Robotronics Club](https://github.com/the-robotronics-club), IIT Mandi.**

An open-source learning platform for robotics: structured learning paths through the best tutorials on the web, with progress tracking, across aerial, mobile, manipulation, perception, and autonomous robotics.

It does not host lessons of its own. Each path puts existing videos, playlists, courses and exercises in a sensible order and links to them. YouTube videos play on the page. Every stage ends with a small project to build. Learners tick off what they finish, with or without an account; in a playlist, they tick each video. A separate page lists books and full courses.

## Run it

You need Python 3.10 or later and Node 22. On Ubuntu, also `sudo apt install python3-venv`.

```sh
make setup
backend/.venv/bin/robolearn create-user YOUR_NAME --role admin
make run
```

Then open http://localhost:8000. `make dev` runs the same with live reload on http://localhost:5173, and `make test` runs all checks.

If you use ROS, run the `robolearn` command as `env -u PYTHONPATH backend/.venv/bin/robolearn`. The Makefile already does this.

## Add tutorials

Each file in `content/paths/` is one path. Edit it and reload the page; there is nothing to import. To add a specialisation, add a file.

```yaml
slug: drones                # same as the file name
title: Drones
summary: Learn how a drone flies, then fly one in Webots.
position: 0                 # order on the home page
stages:
- title: Fly a drone in Webots
  summary: Start here if you have never used a simulator.
  tutorials:
  - title: Install Webots and run your first simulation
    url: https://www.youtube.com/watch?v=...
    source: Kajal Gada      # who made it
    kind: video             # video, playlist, course, guide or exercise
    level: beginner         # beginner, intermediate or advanced
    length: 10 min
    cost: free              # free, signup, trial (first unit free) or paid
    tools: [Webots]
    cover: abcdefghijk      # YouTube video whose picture to show
    note: Why it is worth doing, in one sentence.
  project:                  # optional, one per stage
    slug: square            # ticks are stored under this, so do not change it later
    title: Fly a square and land
    brief: What to build, in a sentence or two.
    goals:                  # results that learners can check for themselves
    - It passes within 2 m of all four corners of a 20 m square
    tip: Optional advice.
    tools: [Webots, Python]
    helps: [https://www.youtube.com/watch?v=...]   # tutorials listed in any path
```

For a tutorial, only `title`, `url`, `source` and `kind` are required. `kind` is `video`, `playlist`, `course`, `guide`, `exercise` or `book`.

The books and courses are in `content/paths/books-and-courses.yaml`. It has `shelf: true`, which makes it a list to choose from: it gets its own place in the menu, and its stages are not numbered. Instructors can do the same on the site under Manage: paste a YouTube link and the title, channel and picture are filled in. The Manage page writes to these same files, so commit them afterwards. It drops any comments in a file that it saves.

Run `make links` now and then. It lists tutorials that have gone offline and videos that can no longer be played on other sites.

Run `make playlists` after adding a playlist by hand, and now and then to pick up new videos. It reads the list of videos from YouTube, up to the first 100, into `content/playlists/`. The Manage page does this by itself for a new playlist. Until it is done, a playlist is a single tick.

## What helped people

Signed-in learners can press “Helped me” beside a tutorial. Everyone sees how many people it helped. In each stage, the one that helped the most people is marked once at least three have pressed the button, and All tutorials can be sorted by it.

## Suggestions and problems

Anyone can suggest a tutorial at the end of a path, or press “Problem?” beside one. Instructors find both under Manage → Suggestions, where a suggestion can be added to a path or dismissed. Nothing appears on the site until an instructor saves it.

## Share it from your own computer

Install [cloudflared](https://github.com/cloudflare/cloudflared/releases), then run `make share` in a second terminal while `make run` is running. It prints a public `https://….trycloudflare.com` address that leads to the site on your computer. No account or router settings are needed.

The address works for as long as both commands run and the computer is awake and online. Each time you run `make share` you get a new address.

## Layout

```
content/paths/      the paths, one file each
content/playlists/  the videos in each YouTube playlist, fetched by make playlists
backend/            FastAPI app: accounts, progress, editing paths
frontend/           React site
data/               database with accounts and progress (created at run time, not in git)
```

## Settings

Environment variables, all optional:

| Variable | Default | |
|---|---|---|
| `SITE_NAME` | RoboLearn | |
| `DATABASE_URL` | SQLite in `data/` | Any SQLAlchemy URL. Only SQLite is tested. |
| `ROBOLEARN_DATA_DIR` | `data/` | |
| `ROBOLEARN_CONTENT_DIR` | `content/` | |
| `COOKIE_SECURE` | off | Cookies are already secure over HTTPS. Set to `1` if your proxy does not send `X-Forwarded-Proto`. |
| `SESSION_DAYS` | 14 | |

## Before you open it to the public

- Put it behind HTTPS. `make share` does this for you.
- Give admins and instructors long passwords. After 10 wrong passwords, an address has to wait 15 minutes before trying that account again.
- Anyone can create a learner account, and email addresses are not asked for or checked.
- Pictures and videos load from YouTube, so visitors' browsers contact it.
