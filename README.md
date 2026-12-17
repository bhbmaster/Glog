# Glog

A local-first workout log for phone and desktop. One tap records a set. After the workout, the same entries explain exactly what changed.

**Design stage.** This repository contains the product proposal and release tests. There is no running app yet. All examples are fictional.

## One lift, two views

| At the bench | After the workout |
| --- | --- |
| **Bench press** · Set 3 of 3 | **Bench press** · 3 working sets |
| Last time · 185 lb × 8 / 7 / 6 | Today · 185 lb × 8 / 8 / 7 |
| Today · 185 lb × 8 / 8 | **+2 reps** at the same weight |
| Tap **−1**, then **Log 185 lb × 7** | **4,255 lb** of volume · up 370 lb |
| Rest starts · Undo stays available | Next target · one more rep on set 3 |

The first usability test is four sets, one adjusted rep, five taps after starting the exercise. The phone can stay in airplane mode.

## What to build first

1. **Train.** Resume instantly, repeat a workout, adjust weight or reps, log, undo and recover after closing the browser.
2. **Review.** Compare matching sets, find a record at each rep count and open the workout behind any point.
3. **Transfer.** Export an encrypted file on one device and merge it on another. Import the same backup twice without duplicating a set.

Next come daily meals, private routines, goal-based training blocks, reviewed imports and optional camera assistance.

Read the [product design](docs/product.md) for the flows and [delivery plan](docs/delivery.md) for milestones, tests and integration limits.

## Privacy

This is a **public** repository. Keep personal logs, lab reports, backups, media, credentials and screenshots containing real information outside the checkout and out of issues. Use invented examples for tests and bug reports.
