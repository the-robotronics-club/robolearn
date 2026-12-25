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
    cover: abcdefghijk      # YouTube video whose picture to show, or isbn:9781107156302 for a book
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

Every path has its own colour and picture in `frontend/src/art.tsx`. A new path shows the mascot until somebody draws one for it.

Write to one person, as you would to a friend. Summaries and project briefs may joke. Goals, tips and anything about safety say exactly what to do.

For a tutorial, only `title`, `url`, `source` and `kind` are required. `kind` is `video`, `playlist`, `course`, `guide`, `exercise` or `book`.

The books and courses are in `content/paths/books-and-courses.yaml`. It has `shelf: true`, which makes it a list to choose from: it gets its own place in the menu, and its stages are not numbered. Instructors can do the same on the site under Manage: paste a YouTube link and the title, channel and picture are filled in. The Manage page writes to these same files, so commit them afterwards. It drops any comments in a file that it saves.

While the site runs, it opens every link once a week. Links that are gone, and videos that can no longer be played on other sites, appear under Manage → Suggestions. `make links` does the same check at once and prints the result.

Run `make playlists` after adding a playlist by hand, and now and then to pick up new videos. It reads the list of videos from YouTube, up to the first 100, into `content/playlists/`. The Manage page does this by itself for a new playlist. Until it is done, a playlist is a single tick.

## What helped people

Signed-in learners can press “Helped me” beside a tutorial. Everyone sees how many people it helped. In each stage, the one that helped the most people is marked once at least three have pressed the button, and All tutorials can be sorted by it.

## Project gallery

Members show what they built under Gallery, by pasting a link to its page. The site reads the title, the maker and the address of the picture from that page, and stores no pictures itself.

| | |
|---|---|
| Title and picture are filled in | Instructables, GitHub, YouTube, Hackster, Arduino Project Hub, Hackaday.io, Thingiverse, Tinkercad, Wokwi, Hugging Face, Codeberg, Vimeo |
| Title is filled in | GitLab |
| Members type the title | Printables, MakerWorld, GrabCAD, Devpost, LinkedIn, Instagram |

The server never opens a link to any other site. To allow one more, add a line to `SITES` in `backend/robolearn/showcase.py`. Members can remove their own entries, and instructors can remove any.

## Questions

Each project has questions and answers under it. Everyone can read them, and signed-in members can write. Instructors find the unanswered ones under Manage → Questions. Members see their own on their account page, which they open by pressing their name.

## Passwords

People change their own password on their account page. The site has no email addresses, so it cannot send a link to someone who forgot theirs. An admin presses “New password link” under Manage → People and sends the link to that person. It works once, for 24 hours. If the only admin forgets theirs, run `backend/.venv/bin/robolearn create-user NAME --role admin` with the same name.

## Backups

While the site runs, it copies the database to `data/backups/` once a day and keeps the last 14 copies. `make backup` makes one at once. The copies hold everyone's account, so keep them private.

They are on the same disk as the site. To survive a broken or lost computer, set `ROBOLEARN_BACKUP_DIR` to a folder on another drive, or one that is synced.

To go back to a copy, stop the site, delete `data/robolearn.db-wal` and `data/robolearn.db-shm` if they are there, and copy the backup over `data/robolearn.db`. Then run `make run`.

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
data/               database with accounts, progress and posts, and its backups (created at run time, not in git)
```

## Settings

Environment variables, all optional:

| Variable | Default | |
|---|---|---|
| `SITE_NAME` | RoboLearn | |
| `DATABASE_URL` | SQLite in `data/` | Any SQLAlchemy URL. Only SQLite is tested. |
| `ROBOLEARN_DATA_DIR` | `data/` | |
| `ROBOLEARN_CONTENT_DIR` | `content/` | |
| `ROBOLEARN_BACKUP_DIR` | `data/backups/` | Where the daily backups go. |
| `ROBOLEARN_CHORES` | on | Set to `0` to switch off the daily backup and the weekly link check. |
| `COOKIE_SECURE` | off | Cookies are already secure over HTTPS. Set to `1` if your proxy does not send `X-Forwarded-Proto`. |
| `SESSION_DAYS` | 14 | |

## Before you open it to the public

- Put it behind HTTPS. `make share` does this for you.
- Give admins and instructors long passwords. After 10 wrong passwords, an address has to wait 15 minutes before trying that account again.
- Anyone can create a learner account, and email addresses are not asked for or checked.
- Any member can post questions, answers and gallery entries, 20 an hour, and they appear at once. Instructors can remove them. Suspending someone under Manage → People hides everything they posted.
- Pictures and videos load from YouTube, and gallery pictures from the site they are on, so visitors' browsers contact those sites.
