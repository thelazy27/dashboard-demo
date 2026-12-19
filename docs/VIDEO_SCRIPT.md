# Setup video script (English, about 10 minutes)

A script for a screen-recorded video that takes a new user from nothing to a working dashboard.
Each scene says what to show on screen, what to say, and which screenshot shows the frame to aim for.
A Swedish version is in [VIDEO_SCRIPT.sv.md](VIDEO_SCRIPT.sv.md).

All screenshots are of the demo (`dashboard.html?demo`), so every holding and amount is made up.
They are 1280 × 720, the size of a 720p video frame.

> Say it in the video too: this is a tool for your own research, not financial advice.

## Before you record

1. **Record the demo, never your own dashboard.** Open the public demo site, or your copy with
   `?demo` at the end of the address, in a private (incognito) browser window. Your real holdings
   live in your normal browser and must never be on screen.
2. Set the browser window to 1280 × 720 (or record that part of the screen) and zoom to 100%.
3. Turn off notifications, and close tabs and apps you do not want in the video.
4. For scene 2 you need a GitHub account that is not your private one, or blur your user name and
   the list of your repositories when you edit the video.
5. The repository viewers copy must be marked as a template: on GitHub, open it, go to
   **Settings**, tick **Template repository**. Otherwise the **Use this template** button is missing.
6. To start the wizard over between takes, press **Reset demo** in the yellow bar at the top.

Speaking pace: about 130 words a minute. Each scene's text fits its time with short pauses for clicks.

---

## Scene 1. What this is (0:00 to 0:30)

**On screen:** the Overview of the demo. Move the mouse slowly over the four summary cards.

![The Overview of the demo](images/video/en/01-overview.png)

**Say:**
"This is a free dashboard for your own savings. It shows what you own, what it is worth, the
dividends you can expect, and helps you plan how much to save each month. It runs in your web
browser, straight from a folder on your computer, and your numbers never leave it. In about ten
minutes you will have your own copy running. Everything you see here is a demo with made-up
numbers. And remember: it is a tool for your own research, not financial advice."

## Scene 2. Get your own copy from GitHub (0:30 to 1:45)

**On screen:** record GitHub live. Show the dashboard's public GitHub page, then each click.
There is no screenshot here, because GitHub pages show account details.

1. Point at the green **Use this template** button, top right. Click it, then **Create a new repository**.
2. Type a name, for example `my-dashboard`.
3. Click **Private**. Hold the mouse there for a second.
4. Click **Create repository**.
5. On the new repository, click the green **Code** button, then **Download ZIP**.

**Say:**
"First you need your own copy. GitHub is a website that stores code and keeps every version of it.
If you do not have an account, make a free one at github.com. Then open the dashboard's GitHub page
and press the green button **Use this template**, then **Create a new repository**. Give it a name,
for example my-dashboard. Now the important part: choose **Private**. Your copy can hold your
settings, so only you should see it. Press **Create repository**. That's it: you now own a copy.
To get the files onto your computer, press the green **Code** button and **Download ZIP**.
No GitHub account at all? You can press **Code** and **Download ZIP** on the original page instead.
You just won't get the easy updates later."

## Scene 3. Unpack and open (1:45 to 2:30)

**On screen:** the Downloads folder. Right-click the ZIP, **Extract All**, choose Documents.
Open the new folder and double-click `dashboard.html`. The setup wizard opens.

![The welcome step of the setup wizard](images/video/en/02-wizard-welcome.png)

**Say:**
"Find the ZIP in your Downloads folder. Right-click it, choose **Extract All**, and put it somewhere
that is backed up, like Documents. Open the folder and double-click the file called dashboard.html.
It opens in your web browser. Use Chrome, Edge or Firefox, and keep using the same one, because
your holdings are saved in that browser. No install, no account, no program to run. The first time,
a short setup wizard opens by itself. Press **Start**."

## Scene 4. The setup wizard (2:30 to 4:30)

**On screen:** go through the wizard one step at a time. Click each choice slowly.

**Step 2, country and currency.** Click **Sweden** (or your country), then the currency.

![Choosing country and currency](images/video/en/03-wizard-country.png)

**Say:**
"First, where you live and pay tax. This picks the tax rules the savings plan uses. Sweden,
Norway, Denmark and Finland are built in. Below it, pick the currency your totals are shown in.
A US share still shows its own price in dollars, but your total is added up in kronor."

**Step 3, broker and account.** Click your broker, then the account type, for example **ISK**.

![Choosing broker and account type](images/video/en/04-wizard-broker.png)

**Say:**
"Next, your broker. If you use Avanza, pick it: that turns on a few Avanza-only parts, like pasting
your holdings straight from Avanza. Then the kind of account you mostly save on. In Sweden that is
usually an ISK, where you pay a small yearly tax on the value instead of tax on gains. You can
compare ISK, KF and a regular account later on the Savings Plan tab."

**Step 4, your holdings.** Type `Global` in the search box, click a fund, type a number of units.

![Adding holdings in the setup wizard](images/video/en/05-wizard-holdings.png)

**Say:**
"Now, what you own today. Search for each stock, fund or ETF, click it, and type how many shares
or fund units you have. You find that number in your broker's app. Just starting out?
Press **Skip this step**, that is fine."

**Step 5, monthly saving.** Type a monthly amount, for example 3000.

![Entering the monthly saving](images/video/en/06-wizard-saving.png)

**Say:**
"How much do you plan to save each month? A rough number is fine. The savings plan and the
'what to buy' list start from it, and you can change it any time."

**Step 6, done.** Show the summary, then click **Finish**.

![The summary at the end of the wizard](images/video/en/07-wizard-done.png)

**Say:**
"Here is a summary of your answers. Press **Finish**. The page reloads once and opens My Portfolio.
If you want to change something later, press **Setup** at the top of the page."

## Scene 5. A quick look around (4:30 to 5:15)

**On screen:** the Overview. Click **Tour** at the top and show the first step, then press Next twice.

![The tour's first step](images/video/en/08-tour.png)

**Say:**
"The **Overview** is your start page: total value, today's change, dividends and news, plus your
money steps: an emergency fund first, then a savings goal, then the day you could stop working.
At the top there are six tabs. If you feel lost, press **Tour**. It walks you through the main parts
in about a minute. And the **Svenska** button switches the page to Swedish."

## Scene 6. My Portfolio and accounts (5:15 to 6:30)

**On screen:** the **My Portfolio** tab. Point at the summary cards, scroll to the holdings table.
Then scroll down to **Accounts & tax**, click **Accounts**.

![The My Portfolio tab](images/video/en/09-my-portfolio.png)

**Say:**
"On **My Portfolio** you see each holding and the whole portfolio. Type the average price you paid
for each holding, and the dashboard shows your gain or loss since you bought. Your broker calls
it the average purchase price."

![Accounts on My Portfolio](images/video/en/10-accounts.png)

**Say:**
"Further down, under **Accounts & tax**, you choose which account each holding is in: ISK, KF or
a regular account. The dashboard then shows the value and a rough yearly tax per account.
Rough is the key word: it is an estimate, your broker's tax statement is what counts."

## Scene 7. Log trades, or import them (6:30 to 7:30)

**On screen:** click **Trade history**. Point at **Choose transaction file (CSV)**, then at the form below.

![Trade history and the import from Avanza or Nordnet](images/video/en/11-trade-history.png)

**Say:**
"From now on, log what you buy, sell and get in dividends here, under **Trade history**. A new
trade also updates your holding. Already have years of trades at Avanza or Nordnet? Download your
transactions file from the broker, as the text on screen explains, and press **Choose transaction file**.
The file is read in your browser only, nothing is uploaded. One warning: that file lists every
trade you made, so never put it in your GitHub repository. Delete it from Downloads when you are done."

## Scene 8. Your monthly routine (7:30 to 8:15)

**On screen:** scroll to **New money**, click **What to buy**. Point at the amount, then the list.

![What to buy with this month's saving](images/video/en/12-buy-next.png)

**Say:**
"Once a month, on payday, open **New money** and **What to buy**. It suggests how to split this
month's saving, and says why for each one: a new sector, a better currency mix, or closer to your
target split. Then you buy at your broker as usual. The dashboard never buys anything itself.
Finally, log the trade. It is a starting point for your own research, not advice."

## Scene 9. The Savings Plan (8:15 to 9:00)

**On screen:** the **Savings Plan** tab. Type a goal and a year in the Goal tracker. Point at the
three cases, then click **When can I stop working?**.

![The Savings Plan's goal tracker](images/video/en/13-savings-plan.png)

**Say:**
"On **Savings Plan** you set a goal, for example one million by 2038, and see whether your monthly
saving gets you there in a bad, a middle and a good case. Fees, tax and inflation are counted.
Next to it, **When can I stop working?** works out how much you would need to live off your
savings. Below, there is an emergency fund check and a monthly and yearly report."

## Scene 10. Find investments (9:00 to 9:30)

**On screen:** click **Find investments**, then **Funds**. Point at the low-cost index card and
the fee filter.

![Find investments, Funds](images/video/en/14-find-funds.png)

**Say:**
"**Find investments** lists stocks, funds and ETFs. Under **Funds** you can filter by fee, and under
**Side by side and charts** the fund score and the fee calculator show what a fee costs you in
kronor over twenty years. Small fees add up to a lot."

## Scene 11. Make a backup (9:30 to 10:00)

**On screen:** click **Backup** at the top. Point at **Save full backup**.

![The Backup window](images/video/en/15-backup.png)

**Say:**
"Last, and important: your holdings are saved only in this browser. Press **Backup** and
**Save full backup** about once a month, and keep the file somewhere safe. **Restore full backup**
puts everything back, also on a new computer. Do not put the backup file in GitHub either."

## Scene 12. Fresh prices and goodbye (10:00 to 10:30)

**On screen:** the `SETUP.md` file on GitHub, scrolled to step 4. Then the Overview again.

**Say:**
"The prices in the folder are from the last update. For fresh prices every weekday, install
Python and run the updater. The SETUP guide in the folder shows it step by step, and it takes
about five more minutes. That's it. You now have your own dashboard. Happy saving!"

---

## Retaking the screenshots

The pictures come from the demo, never from a real portfolio. If a part of the dashboard changes a
lot, retake its picture: open `dashboard.html?demo` in a 1280 × 720 window, follow the scene's
"On screen" steps, and save it under the same name in `docs/images/video/en/` (or `sv/`, after
pressing **Svenska**).
