#!/bin/sh
# ROS puts pytest plugins on PYTHONPATH that break ours, so it is cleared.
cd "$(dirname "$0")" && exec env -u PYTHONPATH .venv/bin/pytest -q "$@"
