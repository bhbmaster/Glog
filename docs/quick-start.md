# Glog quick start for iPhone, Mac and PC

[Open Glog](https://bhbmaster.github.io/Glog/) · [Open 3-year demo](https://bhbmaster.github.io/Glog/?demo=mixed&years=3#progress) · [Back to the README](../README.md)

**Use one device at a time.** Glog saves in your browser. Dropbox syncs the file you export. Before editing on another device, import that file.

[iPhone to computer](#iphone-to-mac-or-pc) · [Computer to iPhone](#mac-or-pc-to-iphone) · [Merge](#merge-without-double-entries) · [AI without a key](#use-chatgpt-claude-or-gemini-without-a-key) · [OpenRouter](#use-ai-inside-glog-with-openrouter) · [Remember my key](#remember-my-openrouter-key)

## Try Glog with sample data

Choose **Settings → Open 3-year demo** for a separate tab with fictional workouts and daily records. You can also open it from the lock screen.

1. In **Progress**, compare **1 year** with **3 years**. Tap a quarter to see workouts or pick a lift in **Training**.
2. Try a set or meal. Reload to undo all demo edits. Close the tab to return to your own log. The demo never uses your saved key or file.

## Start logging in Chrome

**No Glog login needed.** Use Chrome on both devices. Tabs are at the bottom on iPhone and at the top on a computer. Already logging elsewhere? Import your latest backup first.

1. Open **Settings** at the top right. Check lb or kg in **Workout defaults**. **Profile** lets you add your name, weight and height. You can skip setup.
2. In **Train**, use the lift shown or tap **Browse all 221** and search by name or muscle, such as **quads**. Enter weight and reps, then tap **Log set**. The first set starts the timer. Tap **Count only** to skip numbers. End with **Finish → Finish workout**. For attendance alone, use **Log a visit → Save visit**.
3. In **Daily**, tap **Meal**, **Supplement** or **Weight**. You can save a meal or supplement by name alone. Next time, tap a recent meal or tap **Log** beside a supplement. Check your charts in **Progress**.

## Read your charts

Open **Progress**. Charts appear as you log data. Try the 3-year demo to see them filled in.

1. Under **Year → Year over year**, pick a metric and tap a month to compare the same dates across years. **All changes** shows the differences in one list.
2. Under **Recovery**, choose **Volume** or **Sets**. Tap a muscle to see its estimated workload and top exercises.
3. In **Timeline → Trends**, pick two measures and tap a date to line them up. Scroll to **Body stats** for your 7-day average weight.
4. In **Timeline**, check **Food**, **Supplements** or **Labs** for details. In **Supplements**, pick an item marked **Taken** and tap **Compare with training**.
5. To mark a phase, use **Daily → Add entry → Cycle** and name it, for example **PCT**. Select **Highlight → Cycles & phases** in **Training**, **Timeline → Trends** or **Timeline → Labs**. Matching dates alone can’t explain a change.

## Set up Dropbox once

Use the same browser profile or Home Screen icon each time. Another browser can have a separate log.

1. Install Dropbox on both devices and sign in to the same account. Create a private **Dropbox → Glog** folder in Finder on Mac or File Explorer on Windows.
2. On iPhone, open the Dropbox app. In [Files](https://help.dropbox.com/integrations/ios-files-app), tap **Browse → … → Edit**, enable **Dropbox** and tap **Done**.
3. Optional shortcut in [Chrome](https://support.google.com/chrome/answer/9658361?co=GENIE.Platform%3DiOS&hl=en) or [Safari](https://support.apple.com/guide/iphone/iphea86e5236/ios). Tap **Share → Add to Home Screen → Add**. In Chrome, Share is beside the address bar.

## iPhone to Mac or PC

Log on your phone and view charts on your computer. If you only view charts, skip the return trip.

1. Finish your workout. Tap **Data → Export YAML → Full backup**. Choose **Protect with a passphrase** and keep it safe. If connected to OpenRouter, uncheck **Include OpenRouter API key** to leave the key out.
2. Tap **Prepare to share** if shown, then **Share file → Save to Files → Dropbox → Glog**. If needed, download instead. In [Chrome](https://support.google.com/chrome/answer/95759?co=GENIE.Platform%3DiOS&hl=en), choose **Save… → Files**.
3. Wait for Dropbox. In Glog on the computer, click **Data → Choose a file**. Match the export date and time in the filename, then follow the merge steps below.

## Mac or PC to iPhone

After computer edits, send a fresh backup before logging on your phone.

1. Finish the workout. Choose **Data → Export YAML → Full backup**. Check passphrase protection and whether to include your OpenRouter key. Click **Download encrypted YAML** or **Download YAML**.
2. Move the download to **Dropbox → Glog** in Finder or File Explorer. Wait for [Dropbox](https://help.dropbox.com/sync/check-sync-status) to show your files are up to date.
3. On iPhone, tap **Data → Choose a file**. Browse to **Dropbox → Glog**, select that backup and merge.

## Merge without double entries

**Log each event once.** A full backup skips identical records by ID. Logging the same workout separately creates two IDs and counts twice.

1. Choose **Unlock and preview** if asked. Keep **Merge with my log**. Select **Use file settings** if offered to match your name, AI model, units, gyms, goals, privacy and pinned routine. Using a file’s API key is a separate choice.
2. Check counts and changes. If both devices changed, first save separate backups, then reopen the import. See **If copies disagree** below.
3. Tick any required confirmation and tap **Confirm import**. Check **Progress → History** or **Daily** before logging again. If you see **No changes to import**, check for skipped edits.

## If copies disagree

If you see a conflict, Glog keeps local edits by default. Keep both backups until you verify the result.

1. For a changed workout, **Compare all fields**. Choose **Replace existing** only if the file has the correct workout. **Merge details** fills gaps.
2. For other conflicts, **Use the file’s version** applies to every listed conflict, including deletions. Check each first. Avoid **Replace my log and settings** for normal transfers.
3. Export the combined log as your next full backup.

## Remember a file in desktop Chrome

This optional shortcut follows one file. **Choose a file** imports without changing the linked file.

1. If offered, use **Data → Open journal** for a .yaml backup. Review changes and tick any confirmation. Tap **Confirm import** or **Open journal** again, then select **Remember this file**.
2. Next visit, tap **Data → Reconnect**. Unlock if asked. **Save to file** updates records and settings while keeping the file’s original API key, if any. Wait for Dropbox.
3. If the phone exported a new file, open and remember that copy instead. For .yaml.txt, use **Choose a file** and export a fresh backup.

## Use ChatGPT, Claude or Gemini without a key

Sign in to [ChatGPT](https://chatgpt.com/), [Claude](https://claude.ai/) or [Gemini](https://gemini.google.com/) with your existing account. Remove personal details before sharing.

1. In **Daily**, open **Meal → Photo or ingredients**, **Import labs** or **Import weight**.
2. For food, expand **Paste an AI reply or copy a prompt → Copy meal prompt**. For readings, tap **Copy AI prompt or see examples → Copy AI prompt**.
3. Paste the prompt in your chat and attach the photo or text there. Paste the full YAML reply back into the same Glog screen.
4. Tap **Fill meal form** or **Review readings**. Check values and units, then **Save meal** or add the selected readings once.

## Use AI inside Glog with OpenRouter

Optional. OpenRouter connects Glog to GPT, Claude or Gemini. An **API key** is a secret code that lets Glog spend OpenRouter credits. Chat subscriptions do not cover this.

1. On [OpenRouter](https://openrouter.ai/), choose **Sign up** or **Sign in**. Use the same sign-in method next time. Check [Credits](https://openrouter.ai/settings/credits) and add funds if needed.
2. Open [API keys](https://openrouter.ai/settings/keys) → **Create**. Name it **Glog**. Keep **Owner → Me**. Set a small [credit limit](https://learn.openrouter.ai/courses/first-request/create-an-api-key), such as $1, with reset **N/A** for a one-time allowance. A running request can exceed the limit.
3. Tap **Create**. Save the **sk-or-** key in a password manager immediately. It’s shown once. Never share it in chat.
4. In Glog, tap **Settings → OpenRouter** at the top right. Paste your key and tap **Find models**. Glog checks your account’s list and favors **Photos + text** and lower listed prices. Tap **Use suggestion** if shown or choose a model yourself.
5. Tap **Test connection** to ask for “OK”. This can use credits. Neither step sends your log. Tap **Connect** or **Replace key**. By default a new key lasts only in this tab until you disconnect, leave or reload.
6. Try **Daily → Meal → Photo or ingredients → Describe a meal**. Enter “one banana” and tap **Send text**. This shares the description and prompt with OpenRouter and a model provider and uses credits. Review before saving.

## Remember my OpenRouter key

Set this up once per trusted browser profile or Home Screen app. It’s optional and unavailable in the demo.

1. Open **Settings → OpenRouter**. If needed, tap **Encrypt local log**. Choose a unique passphrase of at least 12 characters and save it somewhere safe. Glog can’t recover it.
2. Paste your key once or use the one already connected, including a key you accepted from a backup. Turn on **Remember on this device** and tap **Connect** or **Save key**.
3. Next time, open Glog the same way and unlock your log with that passphrase. Your key is ready for the saved model. Unlocking makes no OpenRouter request.
4. To remove the saved copy, tap **Settings → OpenRouter → Forget & disconnect**. Removing local encryption also forgets it. Neither action revokes the key or changes past backups.

## Take your OpenRouter key to another device

Full backups always save your model. You choose whether to include the connected key. The option to remember it stays on each device.

1. While connected, tap **Data → Export YAML → Full backup**. **Include OpenRouter API key** starts on with passphrase protection and off without it. Plain YAML requires extra confirmation because anyone with the file or copied text can use the key.
2. Open your backup on the other device. Only for a file you trust, check **Use this key in this tab** or **Replace this tab’s key**. Tap **Confirm import** or **Use key**. This sends nothing to OpenRouter.
3. Accepting a file key only changes this tab. To keep it, turn on **Remember on this device** in **Settings → OpenRouter** and tap **Save key**. If you import a different model, Glog won’t automatically use the saved key with it.
4. If photo support is unverified after import, open **Settings → OpenRouter → Find models**, choose a **Photos + text** model and tap **Done** or **Apply model**.
