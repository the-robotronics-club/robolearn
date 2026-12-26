<img src="frontend/public/club.png" alt="Logo of The Robotronics Club" width="96" align="right">

# RoboLearn

**A project of [The Robotronics Club](https://github.com/the-robotronics-club), IIT Mandi.**

An open-source learning platform for robotics: structured learning paths through the best tutorials on the web, with progress tracking, across aerial, mobile, manipulation, perception, and autonomous robotics, from Mars rovers to robots that learn from examples and follow plain words.

It does not host lessons of its own. Each path puts existing videos, playlists, courses and exercises in a sensible order and links to them. YouTube videos play on the page. Every stage ends with a small project to build. Learners tick off what they finish, with or without an account; in a playlist, they tick each video. A separate page lists books and full courses. Ten small robot problems check themselves: you write a few lines of Python and watch what the robot does with them.

[![RoboLearn in four and a half minutes, on YouTube](https://i.ytimg.com/vi/ZEWiM0i_2ro/maxresdefault.jpg)](https://youtu.be/ZEWiM0i_2ro)

**[Watch the demo on YouTube](https://youtu.be/ZEWiM0i_2ro)**: a tour of the whole site in four and a half minutes. The members and numbers in it are made up.

## Run it

You need Python 3.10 or later and Node 22. On Ubuntu, also `sudo apt install python3-venv`.

```sh
make setup
backend/.venv/bin/robolearn create-user YOUR_NAME --role admin
make run
```

Then open http://localhost:8000. `make dev` runs the same with live reload on http://localhost:5173, and `make test` runs all checks.

If you use ROS, run the `robolearn` command as `env -u PYTHONPATH backend/.venv/bin/robolearn`. The Makefile already does this.

## Run it on a server, with Docker

You need Git and Docker with Compose, and nothing else.

```sh
git clone https://github.com/the-robotronics-club/robolearn.git
cd robolearn
docker compose up -d --build --wait
docker compose exec site robolearn create-user YOUR_NAME --role admin
```

The site is now on http://127.0.0.1:8000 of that computer, and comes back by itself after a restart. For another port, put `PORT=8080` in a file named `.env`. The container runs without any special rights, and can only write to its volume, `robolearn_data`.

Visitors reach it through a web server with HTTPS. It needs a domain or subdomain of its own, not a folder of another site. For Nginx:

```nginx
location / {
    proxy_pass http://127.0.0.1:8000;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $remote_addr;
    proxy_set_header X-Forwarded-Proto $scheme;
}
```

Without the last two lines, everyone seems to come from the same address, and a few people with wrong passwords can lock out the others. If Nginx runs in a container too, connect it to the network `robolearn_default` and use `http://site:8000`.

**Update:** `git pull`, then `docker compose up -d --build --wait`. The site never updates itself. The database is upgraded, and new paths, challenges and playlists come along. A path that instructors have changed on the site stays as they left it, and `docker compose logs site` names it.

**Back up:** the site copies its database and pictures to `/data/backups` every day. `docker compose cp site:/data/backups ./backups` brings the copies out. Keep them private, and on another computer.

**Move an existing site:** before the first `docker compose up`, run these in the new place, with a copy from the `data/backups/` folder of the old one. The second line is only needed if members have added pictures.

```sh
docker compose build
tar -C OLD/data -c pictures | docker compose run --rm -T site tar -x -C /data
docker compose run --rm -T site sh -c 'cat > /data/robolearn.db' < OLD/data/backups/robolearn-2026-12-25.db
```

Paths that were edited on the old site have to be in Git first, or be brought along in the same way: `tar -c content | docker compose run --rm -T site tar -x -C /data`.

`docker compose down` stops the site and keeps everything. With `-v` it also deletes the volume, with all accounts in it.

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

## Tutorials written by members

Anyone with an account can write a tutorial on the site: All tutorials → Write one yourself. It has steps with text, pictures, code and YouTube videos, and is saved while they type.

Members send theirs to the instructors, who find it under Manage → Suggestions, choose its path and stage, and publish it or send it back with a remark. A later change goes the same way, and readers keep the approved version until then. What instructors write appears at once. An instructor can take a published one off the site from its own page. It also stays when its author is suspended.

A published tutorial gets an entry in the file of its path, with an address such as `/tutorials/k3f9x2m7qa`, so it can be moved, ticked, voted for and found like any other. Its text is in the database and its pictures are in `data/pictures/`, not in `content/`. A copy of the site without that database leaves such entries out.

The browser shrinks each picture and turns it into a JPEG before sending it, which also removes the place where a photo was taken. Pictures that are in no tutorial are deleted after a day. All pictures together may take 1 GB, and their backup as much again.

## Challenges

A challenge is a small robot problem that is checked automatically. Learners write a function in Python, a drawing shows what the robot does with it, and each goal is marked as reached or not, with the measured result. There are no rankings.

The code runs in the learner's own browser and never on your server. Python comes from [Pyodide](https://pyodide.org) on cdn.jsdelivr.net: about 6 MB on the first visit, after which the browser keeps it. It runs in a sealed frame that cannot reach the site, the account or the rest of the internet, and it is stopped after 10 seconds. Because the check runs in the browser too, a determined person can fake a solved challenge, just as anyone can tick a tutorial they never opened.

Each challenge is two files in `content/challenges/`, and a stage shows it with a line `challenge: its-slug`. Instructors can also pick it for a stage under Manage.

`hold-your-height.yaml` has the text and the code that learners start with:

```yaml
slug: hold-your-height      # same as the file name; solved ones are stored under this, so do not change it later
title: Hold your height
level: intermediate
brief: The story, in two or three sentences. It may joke.
task: Exactly what to write. Put code between `backticks`.
goals:                      # checked in this order, six at most
- After 8 seconds it is within 10 cm of the target, and it stays there
hints: [From a nudge, to nearly the answer]
helps: [https://www.youtube.com/watch?v=...]   # tutorials listed in any path
starter: |
  def thrust(height, speed, target, memory):
      return 0
```

`hold-your-height.py` has a function `judge(code, lab)`. It calls the learner's function, simulates the robot, draws it and judges the goals:

```python
def judge(code, lab):
    film = lab.round("The drone alone", (0, -1, 20, 13), 25)        # name, the visible area, pictures per second
    push = code.number("thrust", 0.0, 0.0, 10.0, {})                # a friendly message if it is no number
    film.frame(["drone", 1, 0, 0])                                  # one picture
    lab.goal(0, push > 9.81, f"It pushed with {push:.1f} N.")       # which goal, reached or not, what was measured
```

The shapes that can be drawn are in `frontend/src/lab/Replay.tsx`, and `frontend/src/lab/harness.py` has everything that `code` and `lab` can do. Add a solution as `backend/tests/solutions/<slug>.py`: `make test` checks that it reaches every goal and that the starter does not.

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

## Learning together

Up to eight people can take a path as a group. They get a link to share, and members see each other's name and what they finished in that path, in the order they joined and never as a ranking. A group can have a plan of one stage every week or every two weeks, or none. Whoever has been in it the longest can change the plan, correct the stage and take people out. When they leave, the next one takes over.

A group is either listed for everyone or only reached by its link. Instructors see all groups under Learn together, without the members' progress, and can close one.

## Where do I start?

`/start` asks three questions and suggests a route. The answers stay in the address of the page and are not stored. Give a new path its own phrase in `WISHES` in `frontend/src/pages/Start.tsx`; until then it is offered by its title.

## Visits

Manage → Visits shows how many visits there were each day, which paths, tutorials, challenges and pages were opened, and at which stage people stop.

These are only totals for each day, such as “14 times on 25 December”. The browser remembers what it has already reported, so the server needs no cookie, address or number to tell visitors apart, and stores none. Instructors are not counted, nor are browsers that ask not to be tracked. `make run` does print the address of every request in the terminal, as servers do.

## Questions

Each project has questions and answers under it. Everyone can read them, and signed-in members can write. Instructors find the unanswered ones under Manage → Questions. Members see their own on their account page, which they open by pressing their name.

## Passwords

People change their own password on their account page. The site has no email addresses, not even of people who sign in with Google, so it cannot send a link to someone who forgot theirs. An admin presses “New password link” under Manage → People and sends the link to that person. It works once, for 24 hours. If the only admin forgets theirs, run `backend/.venv/bin/robolearn create-user NAME --role admin` with the same name.

## Deleting an account

`backend/.venv/bin/robolearn delete-user NAME` deletes an account with its progress, posts and tutorials, after asking once more. With Docker: `docker compose exec site robolearn delete-user NAME`. Manage → People shows the username.

The pages `/privacy` and `/terms` say what the site keeps and what it expects. They are in `frontend/src/pages/Rules.tsx`. Change them when you change what is stored, or when other rules apply where you run the site.

## Sign in with Google

Off until you register the site at Google, which is free:

1. In the [Google Cloud console](https://console.cloud.google.com/auth/overview), make a project and fill in the consent screen. Choose “External” to let everybody in. The links for the privacy policy and the terms are the address of your site with `/privacy` and `/terms`, and the authorised domain is the part that you registered, such as `example.org`. If it offers “Internal”, that means only the accounts of your organisation.
2. Under Clients, create a client of the type “Web application”. As “Authorised redirect URI”, give the address of your site followed by `/api/auth/google/callback`, such as `https://robolearn.example.org/api/auth/google/callback`. Add `http://localhost:8000/api/auth/google/callback` to try it on your own computer.
3. Under Audience, press “Publish app”.
4. Put the two values that you got in a file named `.env` in this folder, without quotes, and start the site again with `make run` or `docker compose up -d`:

```sh
GOOGLE_CLIENT_ID=….apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=…
```

The secret is a password: `.env` stays out of Git, and out of chats. Google only sends people back to addresses that you registered, so with `make share` you have to add the new address each time. Until then Google shows “redirect_uri_mismatch”.

The site asks Google for a name and an account number, and never for an email address. New people choose the name that others see. Whoever has an account already can connect it, on that same page or on their account page. Passwords keep working, and an admin can send a “New password link” to somebody who only used Google until now.

## Backups

While the site runs, it copies the database to `data/backups/` once a day and keeps the last 14 copies. The pictures in members' tutorials are copied to `data/backups/pictures/`. `make backup` makes one at once. The copies hold everyone's account, so keep them private.

They are on the same disk as the site. To survive a broken or lost computer, set `ROBOLEARN_BACKUP_DIR` to a folder on another drive, or one that is synced.

To go back to a copy, stop the site, delete `data/robolearn.db-wal` and `data/robolearn.db-shm` if they are there, and copy the backup over `data/robolearn.db`. If pictures are missing, copy them back to `data/pictures/`. Then run `make run`.

## Suggestions and problems

Anyone can suggest a tutorial at the end of a path, or press “Problem?” beside one. Instructors find both under Manage → Suggestions, where a suggestion can be added to a path or dismissed. Nothing appears on the site until an instructor saves it.

## Share it from your own computer

Install [cloudflared](https://github.com/cloudflare/cloudflared/releases), then run `make share` in a second terminal while `make run` is running. It prints a public `https://….trycloudflare.com` address that leads to the site on your computer. No account or router settings are needed.

The address works for as long as both commands run and the computer is awake and online. Each time you run `make share` you get a new address.

## Layout

```
content/paths/      the paths, one file each
content/challenges/ robot problems: the text and the check of each
content/playlists/  the videos in each YouTube playlist, fetched by make playlists
backend/            FastAPI app: accounts, progress, editing paths
frontend/           React site
Dockerfile, compose.yaml   the site in a container
.github/workflows/  the tests that GitHub runs after every push
data/               database with accounts, progress, posts and members' tutorials, their pictures, and the backups (created at run time, not in git)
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
| `FORWARDED_ALLOW_IPS` | `127.0.0.1` | The proxies that may say who a visitor is and that they use HTTPS. `compose.yaml` adds Docker's own networks. |
| `COOKIE_SECURE` | off | Cookies are already secure over HTTPS. Set to `1` if your proxy does not send `X-Forwarded-Proto`. |
| `SESSION_DAYS` | 14 | |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | none | See [Sign in with Google](#sign-in-with-google). |

## Before you open it to the public

- Put it behind HTTPS. `make share` does this for you.
- Give admins and instructors long passwords. After 10 wrong passwords, an address has to wait 15 minutes before trying that account again.
- Anyone can create a learner account, and email addresses are not asked for or checked.
- Any member can post questions, answers and gallery entries, 20 an hour, and they appear at once. Instructors can remove them. Suspending someone under Manage → People hides everything they posted. Tutorials that members write wait for an instructor first.
- Pictures and videos load from YouTube, and gallery pictures from the site they are on, so visitors' browsers contact those sites.

## Licence

The code, and the texts we wrote ourselves, are under the [MIT licence](LICENSE): use them as you like, and keep the copyright notice. The tutorials, videos, books and pictures that the site links to belong to the people who made them, and the licence does not cover the name and logo of The Robotronics Club.
