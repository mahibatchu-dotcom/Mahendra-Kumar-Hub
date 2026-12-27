# Mahendra Kumar Hub

Personal CFA preparation, notes, daily routines and study dashboard, hosted on GitHub Pages.

## Install on your phone or tablet

The Hub is a **Progressive Web App (PWA)**. It uses the same website and account data on laptop, phone and tablet; you do **not** need to publish an APK or install from an app store.

Visit: https://mahibatchu-dotcom.github.io/Mahendra-Kumar-Hub/

- **Android (Chrome):** open the link, tap the Chrome menu (**⋮**), and choose **Install app** or **Add to Home screen**. Chrome may also show an **Install app** button inside the Hub.
- **iPhone or iPad (Safari):** open the site in Safari, tap **Share**, then **Add to Home Screen**.
- **Laptop (Chrome or Edge):** open the Hub and use the browser's **Install app** action when offered.

The installed app can cache its public shell (basic HTML/JavaScript and launcher assets). **Sign-in, synced notes, CFA planner saves, calendar and AI features still require an internet connection.** The service worker does not cache private account records or medicine data.

## CFA revision planner

Go to **CFA → Revision plan**.

1. Set your exam date in **CFA → Today**. Choose your plan start date and reserve 10–15 days before the exam for mocks.
2. The planner shows a **total study-day budget for each subject** and an **estimated number of study days per chapter**. The estimates use syllabus weight, subject difficulty and the chapter counts in your existing books/tracker. When no chapter counts are available, it temporarily assumes 8 chapters; enter or import your chapter list for a better estimate.
3. **Choose chapters in any order.** Add a chapter as **To study**, or log it as already studied with the actual study date.
4. After you mark a chapter as studied, the planner automatically schedules revisions for **Days 3, 7, 14 and 30**. Difficult revisions get extra next-day practice.
5. The revision calendar shows outstanding and overdue revision tasks. It does not dictate which new chapter to study on a particular date.

The subject and chapter-day allocations are planning estimates, not promises of how long a particular chapter will take; adjust subject difficulty and revise the plan as you learn your actual pace.

## Development

- `index.html`: main browser interface
- `cfa-planner.js`: chapter study estimates, flexible tracking and spaced revisions
- `manifest.webmanifest`: installable app metadata and launcher icon references
- `install.js`: service-worker registration and install affordance
- `sw.js`: caches only the public app shell
- `icons/`: PNG launcher icons
- `.github/workflows/`: automated scripts and tasks

The Firebase Firestore rules must allow authenticated users to access their own `users/{uid}/cfaRevisionChapters/{chapterId}` collection. Test this before merging.
