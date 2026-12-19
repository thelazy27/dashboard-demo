# Getting started, in pictures

A picture guide for first-time users. It takes about 10 minutes and needs no coding.
The pictures show the demo, so every holding and amount in them is made up.
For fresh prices, the daily update and the optional extras, see [SETUP.md](../SETUP.md).
Want to make a video of it? The [setup video script](VIDEO_SCRIPT.md) ([på svenska](VIDEO_SCRIPT.sv.md)) has the words and screenshots.

> This is a tool for your own research, not financial advice.

## Step 1. Get your own copy

You need your own copy of the files. There are two ways to get one:

**A. With a GitHub account (recommended, keeps your copy easy to update)**

1. Open the dashboard's page on GitHub.
2. Press the green **Use this template** button at the top right, then **Create a new repository**.
3. Give it a name, for example `my-dashboard`, and choose **Private**. Your copy will hold
   your settings, so keep it private.
4. Press **Create repository**. You now have your own copy on GitHub.
5. To get the files onto your computer, press the green **Code** button on your new repository,
   then **Download ZIP**. (If you know Git, you can clone it instead.)

**B. Without a GitHub account**

1. Open the dashboard's page on GitHub.
2. Press the green **Code** button, then **Download ZIP**.

Then, for both ways: unpack the ZIP file (right-click it, then **Extract All** on Windows) into a
folder that is backed up, for example Documents.

## Step 2. Open the dashboard

Double-click `dashboard.html` in the folder. It opens in your web browser. Use Chrome, Edge or
Firefox, and keep using the same one, because your holdings are saved in that browser.

## Step 3. Answer the setup wizard

The first time, a short setup wizard opens by itself. Press **Next** after each step.
You can open it again later with **Setup** at the top of the page.

**Welcome.** What the dashboard is and that everything stays in your browser.

![The welcome step of the setup wizard](images/setup-1-welcome.png)

**Country and currency.** Pick where you live and which currency your totals should be shown in.

![Choosing country and currency](images/setup-2-country.png)

**Broker and account.** Pick your bank or broker and the kind of account you save on
(for example ISK in Sweden). This turns the matching parts of the dashboard on or off.

![Choosing broker and account type](images/setup-3-broker.png)

**Your holdings.** Search for each stock, fund or ETF you own and type how many you have.
You find the number in your broker's app. Skip this if you are just starting out.

![Adding holdings in the setup wizard](images/setup-4-holdings.png)

**Monthly saving.** How much you plan to save each month. The Savings Plan and the
"What to buy" list start from it.

![Entering the monthly saving](images/setup-5-saving.png)

## Step 4. Look around

The **Overview** is the start page: your total value, today's change, dividends and news.
Press **Tour** at the top for a one-minute walk through the main parts.

![The Overview tab](images/overview.png)

On **My Portfolio** you add what you paid for each holding, to see your gain or loss.
Below the table are four sections: Accounts & tax, Check-up, New money and Dividends.
Under **Check-up**, the **Cheaper funds** button lists your funds and ETFs by what their fee costs you a year,
with a cheaper one of the same kind next to each and what you would keep over 10 years.
Under **New money**, the **Monthly autopilot** turns your monthly saving into an order list: how much to put into each holding,
and about how many shares or fund units, so your mix moves toward the target share you set under Rebalancing without selling.
When you have bought, press **I bought these: log them** and the buys go into your trade history.

![The My Portfolio tab](images/my-portfolio.png)

## Step 5. Your monthly routine

From the day you choose (the 25th to begin with), a yellow note on the Overview reminds you to
put the month's saving to work. It goes away when you log a trade or press **Done for this month**.
To get a reminder on your phone too, go to **Savings Plan**, scroll to **Monthly and yearly report**, and press
**Add to my calendar**. Open the file that downloads, and your calendar app adds a monthly reminder.

![The monthly reminder on the Overview](images/monthly-reminder.png)

1. Press **See this month's plan**. The Monthly autopilot shows how to split this month's money over what you own.
2. Buy at your bank or broker, as usual. The dashboard never buys anything itself.
3. Press **I bought these: log them**, check the units and prices, and save. Or press **Log a trade** on the Overview note and fill in what you bought. Log dividends you receive there too.

![Logging trades and dividends in the trade history](images/trade-history.png)

Under **Dividends**, **Received** shows the dividends you have logged, month by month, with one
colour per year.

![Dividends received, month by month](images/dividends-received.png)

## Step 6. Compare fund fees

Go to **Find investments**, then **Funds**, scroll to **Side by side and charts** and pick
**Fund score**. The first part under the fund list gives each fund a score from 0 to 100 from its fee,
Sharpe ratio, risk level and how many years of history it has, and marks "Pick one" when a fund overlaps a
higher-scored fund of the same kind. The fund list also has a Score column you can sort by.

**Fee calculator**. Enter your amount and monthly saving to see what each fund's fee costs you in
money over 10 and 20 years, and which cheaper fund of the same kind there is.

![The fee calculator](images/fee-calculator.png)

## Step 7. Make a backup now and then

Your holdings are saved only in your browser. Press **Backup** at the top, then
**Save full backup**, about once a month. The file lands in your Downloads folder; keep it
somewhere safe. **Restore full backup** puts everything back, also on another computer.

Under **Open in Excel** you can download your holdings, trades and history as spreadsheet files.

![The Backup window](images/backup-and-excel.png)

## Next steps

- Fresh prices every day: [SETUP.md](../SETUP.md), steps 4 to 6.
- All settings: `settings.js`, explained in [SETUP.md](../SETUP.md), step 2.
- Try it first without your own numbers: open `dashboard.html?demo`.
- On your phone: publish the demo on GitHub Pages ([SETUP.md](../SETUP.md), step 9) and add it
  to your home screen as an app.
