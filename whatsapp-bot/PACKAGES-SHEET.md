# Manage packages from a Google Sheet

Add, change or hide packages by editing a Google Sheet. No code, no GitHub. The bot checks the sheet every 2 minutes.
If the sheet is not connected, unreachable or empty, the bot keeps using the last good list (or the packages in `config.js`).

## One-time setup (about 10 minutes)

1. Go to sheets.google.com, click **Blank spreadsheet**, name it `Raudah Packages`.
2. **File, Import, Upload**, choose `packages-sheet-template.csv` (in this folder), pick **Replace spreadsheet**, Import data.
3. **File, Share, Publish to web**. Under Link choose the sheet tab and **Comma-separated values (.csv)**, click **Publish**, and copy the link.
4. In Render: your service, **Environment**, add `PACKAGES_SHEET_URL` = that link, Save. The bot restarts and reads the sheet.
5. Check the Render logs for `Packages from sheet: 8 Umrah, 4 Ramadan, 0 rows skipped`.

The published link shows only the package information your customers already see.

## Day to day

| To do this | Do this in the sheet |
| --- | --- |
| Add a package | Add a row under the others (or anywhere); fill the columns below |
| Change a date or price | Edit the cell |
| Remove a package | Delete the row, or type `No` in the Show column to hide it and keep it for later |
| Reorder | Move the rows: the list shows them top to bottom |

Changes appear in the bot within about 2 to 5 minutes (Google also caches published sheets for a few minutes).

## Columns (keep the first row exactly as is)

| Column | What to type |
| --- | --- |
| Type | `Umrah` or `Ramadan` |
| Title | Shown in the list, for example `3 February Package` (24 characters or fewer) |
| Departure | For example `3 February, 2027` |
| Return | For example `17 February, 2027` |
| Airline | Optional, for example `Egypt Air` |
| Airports | Optional. Empty means Abuja, Kano, Lagos. Otherwise type them with commas, for example `Kano` |
| Economy, Luxury, Premium | A number such as `2700000` (the bot shows `₦2,700,000`). Leave Premium empty if the package has none |
| Show | Empty or `Yes` to show; `No` to hide |

Rules: at most 10 packages per type (WhatsApp limit). A row with a missing Type, Title, Departure, Return or price is skipped and counted in the log line.
If a type has no visible packages, the bot offers a Bookings chat instead of an empty list.
