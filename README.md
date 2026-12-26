# Barber Slot

Book a barber and a time slot from your phone. Built for barber shops in Bengaluru.

**Live:** https://barber-slot-blr.web.app  ·  **Shop owners:** https://barber-slot-blr.web.app/shop

## For customers
- Pick the services (haircut, beard, colour, facial…) and see the total time and price.
- Choose a barber by photo, age, languages spoken, years of experience and star rating.
- Choose a **backup barber** in case your first choice is running late.
- See every time slot for the day: free slots are dark and tappable, booked / lunch / tea / past slots are greyed out.
- Pay a small booking amount by UPI (PhonePe, Google Pay, Paytm, or QR). It is taken off the final bill.
- Cancel up to 2 hours before and keep the amount as credit for next time.
- Rate the barber after the haircut, and get a "time for your next haircut" reminder.

## For the shop owner (/shop)
- Add barbers with photo, languages, working days. Mark a barber off for a day and message the customers already booked.
- Bookings board: Arrived, Done, Did not come, Booking amount received.
- Shows the **free time before the next customer**, so the barber only offers extras (beard, massage, colour) that fit.
- "Running late": message the next customer or move them to their backup barber.
- Walk-in and phone bookings, 1-hour WhatsApp reminders, list of customers due for a haircut.
- Settings: hours (default 6 am – 10 pm), lunch and tea breaks, services and prices,
  booking amount with **peak-time extra**, **urgent extra** and **early-booking discount**.
- Share link and QR code for the counter.
- Records: for any dates, how many appointments each day had, and how many were done, did not come, cancelled or were never marked, with earnings and a count for each barber.

## Install on your phone
Open the link in Chrome on Android and tap **Install** (or menu ⋮ → *Add to Home screen*).
On iPhone, open it in Safari, tap **Share → Add to Home Screen**.

## Tech
Plain HTML, CSS and JavaScript (no build step), Firebase Hosting, Firestore (asia-south1). Customers book with just their name and phone number (no sign-in); only the shop owner signs in with Google.

```
public/
  index.html   customer page
  shop.html    shop owner page
  common.js    shared helpers (slots, breaks, pricing, UPI links, photos)
  style.css
  config.js    Firebase web settings (public by design; access is controlled by firestore.rules)
firestore.rules  who can read and write what
```

## Deploy
```
npm install -g firebase-tools
firebase login
firebase deploy
```

## Notes
- UPI payments go straight to the shop's UPI ID. The app cannot confirm them on its own; the customer enters the UPI reference and the owner taps "Booking amount received".
- WhatsApp messages open ready to send; someone has to press Send.
