# Glog quick start for iPhone and PC

[Open Glog](https://bhbmaster.github.io/Glog/) · [Back to the README](../README.md)

**Glog remembers your log in this browser. Dropbox syncs the backup file.** The easiest routine is to log on your phone and copy the results to your PC when you want to see the charts. If you edit on both, switch devices one at a time.

## Set up your iPhone and PC once

1. On your PC, create a private **Glog** folder in [Dropbox](https://help.dropbox.com/create-upload/add-files). Open [Glog](https://bhbmaster.github.io/Glog/) in your usual browser.
2. On your iPhone, install Dropbox and sign in to the same account. In [Files → Browse → … → Edit](https://help.dropbox.com/integrations/ios-files-app), turn on **Dropbox** and tap **Done**.
3. Open [Glog](https://bhbmaster.github.io/Glog/) on your phone. To put it on your Home Screen, follow the row for your browser.

| iPhone browser | Add Glog to your Home Screen |
| --- | --- |
| [Safari](https://support.apple.com/guide/iphone/iphea86e5236/ios) | Open the page menu or tap **Share → Add to Home Screen**. Turn on **Open as Web App** if offered, then **Add**. |
| [Chrome](https://support.google.com/chrome/answer/9658361?co=GENIE.Platform%3DiOS&hl=en) | Tap **Share** beside the address bar, then **Add to Home Screen → Add**. |

Use the same icon or browser each time. A different browser or a newly installed copy may start with an empty log. Import your latest backup there before logging.

## Switch devices

1. **On the device you just used**, finish your workout. Go to **Data → Export YAML → Full backup**. This includes private entries, so choose **Protect with a passphrase** on each export and keep the passphrase safe.
2. **Save to Dropbox → Glog** and wait for the upload.
   - **PC** — Download the backup and move it into the folder in File Explorer.
   - **iPhone** — Tap **Prepare to share** if shown, then **Share file → Save to Files**. If sharing is unavailable, download the YAML. In [Safari](https://support.apple.com/en-us/102440), move it from **Downloads** in Files. In [Chrome](https://support.google.com/chrome/answer/95759?co=GENIE.Platform%3DiOS&hl=en), choose **Save… → Files** or **Share → Save to Files**.
3. **On the other device**, open **Data → Choose a file** and select the newest copy in Dropbox. Unlock it if asked. Keep **Merge with my log**. Select **Use file settings** if you want the file’s pinned routine, gyms and goals. Review conflicts and tap **Confirm import**.
4. Check **Progress → History** for your last workout. After editing, repeat these steps in reverse before switching back.

**PC shortcut** — In desktop Chrome, if available, use **Data → Open journal** for a `.yaml` file. Choose **Remember this file** for **Reconnect** next time. After edits, tap **Save to file**. If the phone exported a newer copy, open that copy instead. For `.yaml.txt`, use **Choose a file**. [How linked files work](yaml.md#linked-journal-files).

On iPhone, Chrome and Safari reopen your local log automatically. Pick the Dropbox backup again only when bringing over changes from another device. A remembered PC file can’t fetch a newer backup with a different filename.

If both devices changed, keep both backups. [Review conflicts](yaml.md#overlap-review) before saving. Local edits win by default.

## Log in seconds

Open **Train** and use your routine or tap **Browse all** to pick a lift.

| What you did | What to tap |
| --- | --- |
| One set | Check weight and reps, then **Log set**. The first set starts the clock. Use **Next** to move on and **Finish** to end the workout. |
| All remaining sets of one exercise | **Log exercise**. Check the numbers and confirm. |
| The whole routine | **Log day**. Check the weights, uncheck anything skipped and confirm to finish. |
| Stairs in your routine | Check the total minutes, then **Log time**. |
| A set without numbers | **Count only**. |
| A gym visit | **Log a visit → Save visit**. Exercise names are optional. |

## Log the rest of your day

Choose the date in **Daily**.

- Tap **Weight** for one weigh-in. For several readings, use **Import weight** or **Import labs**. Paste or load YAML, CSV or TSV, or use a photo with an [optional AI tool](../README.md#optional-ai-imports). Under **Review readings**, check dates, numbers and units, then tap **Add** with the selected count.
- Tap **Meal** to type totals or **Photo or ingredients** to add a meal photo, label or portions. For an AI estimate without a photo, tap **Describe a meal** and type or dictate what you ate. Check the totals, tap **Use values** or **Use estimate** if shown, then **Save meal**.
- Use **Add entry** for supplements, sleep, labs, cycles and notes. For a repeat supplement, tap **Log** or **Skip**.

Open **Progress → Training** for lift charts, **Recovery** for the muscle map or **Timeline** for daily trends. **Plan** lets you change your routine.
