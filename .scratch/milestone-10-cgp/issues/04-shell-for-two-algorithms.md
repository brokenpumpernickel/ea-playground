# 04 The app shell serves two algorithms

Status: ready-for-agent
Type: task
Blocked by: 03
Spec: ../spec.md

## What to build

Split the session into a shared part (cursor, playback, history, notices) and the GA session; add the CGP session; the problem menu gains *Cartesian GP*; the app swaps screens when the algorithm changes; the top bar takes its stages from the session. ADR 0008.

## Done when

- Every GA test passes unchanged apart from lists of menu entries.
- Switching to Cartesian GP and back asks first, as other switches do; stepping, playback, history and shortcuts work on the CGP run.

## Comments
