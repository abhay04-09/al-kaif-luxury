/**
 * The words behind the Guide button, one entry for each page of the panel.
 *
 * Written for shop staff, in plain English. When a page gains, loses or renames
 * a button, change its entry here in the same commit, or the guide will mislead.
 */
export type GuideSection = {
  title: string;
  /** "Name — what it does" lines, or numbered steps. */
  items: string[];
  steps?: boolean;
};

export type Guide = {
  title: string;
  about: string;
  sections: GuideSection[];
  careful?: string[];
};

export const GUIDES = {
  dashboard: {
    title: 'Dashboard',
    about: 'Start every day here: the "To do today" box shows everything waiting on someone.',
    sections: [
      {
        title: 'To do today',
        items: [
          'Each box is one job, with how many are waiting. Click it to open that list already filtered.',
          'Orders to pack — new orders. Pack them, then mark Fulfilled.',
          'Packed, book the courier — press Ship with Shipmozo on each.',
          'Waiting for pickup — the courier has not collected them yet.',
          'Returns (RTO) on the way — press Mark received when the parcel is back. Stock returns then.',
          'Refunds owed — cancelled orders that were paid. Send the money, then mark it sent.',
          'Reviews to approve, products running low, out of stock, and products without a photo.',
          'When nothing is waiting it says "All caught up". Boxes with nothing in them are hidden.',
        ],
      },
      {
        title: 'The four boxes',
        items: [
          'Paid Revenue — the total of all orders whose payment is marked Paid. It covers all time, not only today.',
          'Orders — every order ever placed, and how many are Unfulfilled.',
          'Products — pieces in the shop, with the number out of stock.',
          'Subscribers — people who joined the newsletter.',
        ],
      },
      {
        title: 'Lists',
        items: [
          'Latest Orders — the six newest orders. "View all" opens the Orders page.',
          'Featured Pieces — up to five products marked with a star.',
        ],
      },
    ],
  },
  products: {
    title: 'Products',
    about: 'All pieces on sale. Add new ones, change details, and keep stock correct.',
    sections: [
      {
        title: 'Finding a product',
        items: [
          'All / In stock / Running low / Out of stock — the tabs filter by stock. Running low means a counted piece has only a few left (3 or fewer unless set otherwise).',
          'Search — type the name, SKU code or subtitle.',
          'All categories / All sections — filter by category, or by price class (Classic, Standard, Premium).',
          'Sort — newest, oldest, A to Z, or by price.',
          'Per page and page numbers — at the bottom of the list.',
          'Export — downloads the products you are looking at (after filters) as a spreadsheet file.',
          'Import Excel — add many products at once from a spreadsheet (see below).',
          '"No photo — hidden from the website" — the piece is saved but customers cannot see it until it has a photo.',
        ],
      },
      {
        title: 'In the list',
        items: [
          'Stock, counted piece — use minus and plus, or type a number and press Enter. It saves at once.',
          'Stock, not counted piece — press Count to start counting. It starts at 0 (shows as sold out), so type the real number straight away.',
          'Stop counting — clear the number box and press Enter.',
          'Star — marks the piece as Featured, or removes the mark.',
          '⋯ menu, Edit — opens the product form.',
          '⋯ menu, Duplicate — makes a copy straight away, with "(Copy)" in its name and a new code. The copy is a live product, so edit it immediately.',
          '⋯ menu, Archive — hides the piece from the website but keeps it. You can restore it from the Archived page.',
          '⋯ menu, Delete — removes the piece for good.',
        ],
      },
      {
        title: 'Change many products at once',
        steps: true,
        items: [
          'Tick the box at the start of each row, or the box in the header for the whole page.',
          '"Tick all matching the filters" ticks every product that fits your search and filters, on all pages.',
          'Choose: Add to collection, Change category, Featured, Not featured, or Archive.',
          'Wait for the message saying how many were done. Ticks are cleared after.',
        ],
      },
      {
        title: 'How to add a product',
        steps: true,
        items: [
          'Press Add Product.',
          'Fill Name and Selling Price. Prices include GST.',
          'Choose Category and Sub-category. The sub-category decides where it appears on the website, so do not leave it empty.',
          'Add the main photo and any gallery photos.',
          'Fill Description, Stock Quantity and Net Quantity.',
          'Tick the Collections it belongs in (any number).',
          'Open the SEO section for the Google title, description and the web address. The web address is made from the name if left empty; changing it later keeps the old link working.',
          'Press Save Product.',
        ],
      },
      {
        title: 'Add many products from Excel',
        steps: true,
        items: [
          'Press Import Excel, then Download template.',
          'Fill the Products sheet, one product per row. The Help sheet lists every column and the categories and collections you can use.',
          'Press Upload filled sheet. Every row is checked; problems are listed with their row number and nothing is saved.',
          'Fix the sheet and upload again until it says all rows are right, then press Import.',
          'Add photos to the new pieces afterwards. Until then they stay hidden from the website.',
        ],
      },
      {
        title: 'The product form',
        items: [
          'The form is in three parts: the must-haves at the top (name, code, category, price, stock, photos), then the description, then "More details", which is optional and folded away.',
          'Sub-category — must be chosen when the category has sub-categories. Offers and combos work by sub-category.',
          'Price check — under the prices, shows what a customer really pays: the offer running on this piece, the combos it can be picked in, and which coupons work on it.',
          'Subtitle / Materials — a short line under the name.',
          'SKU / Product code — your own code. Leave blank and one is made for you.',
          'Selling price — what the customer pays. The class (Classic, Standard, Premium) is set from this price automatically.',
          'MRP — optional higher price shown crossed out with a discount badge. It must be more than the selling price.',
          'Colour — the name of this piece\'s colour. "Choose the exact shade" sets the colour dot yourself.',
          'Colour group (in More details) — pick an existing group from the list to link this piece to the same design in other colours. Red text warns if you typed a colour instead of a design.',
          'Size options — type a size and press Enter. Customers must choose one.',
          'Dimensions — optional length, height and width.',
          'Photos — upload, drag a picture in, paste with Ctrl+V, or paste a picture link. The red cross removes a photo.',
          'Google listing (SEO, in More details) — made automatically from the name and description. Type only to change it.',
          'Stock quantity — how many you have. Blank means not counted. 0 shows as sold out.',
          'Net quantity — what is in the box, for example "1 pair" or "Set of 4".',
          'In Stock / Featured / New Arrival — tick boxes.',
        ],
      },
      {
        title: 'One design in several colours',
        steps: true,
        items: [
          'In the product form, find the Colours box and tap each colour. For a colour not listed, type its name and press Add colour.',
          'If you are editing an old piece, first fill its own Colour box.',
          'Add photos for every new colour. At least one is needed. Tap a photo to make it the main one.',
          'Fill stock for each colour. Leave Price and MRP empty to use the same as the design.',
          'Press Create (or Save and add). Each colour becomes its own product, linked to the others.',
          'To separate a colour later, press Unlink next to it.',
        ],
      },
    ],
    careful: [
      'Delete cannot be undone. Use Archive if you may want the piece again.',
      'Closing the product form without pressing Save loses what you typed.',
      'If saving several colours stops halfway, fix the problem and press Save again. Saved colours are not made twice.',
    ],
  },

  archived: {
    title: 'Archived',
    about: 'Pieces hidden from the website but kept safely. Their order history stays.',
    sections: [
      {
        title: 'What you can do',
        items: [
          'Search, stock tabs, filters and sorting — work the same as on the Products page.',
          'Export — downloads the archived list as a spreadsheet file.',
          '⋯ menu, Restore — puts the piece back in the shop.',
          '⋯ menu, Edit — change details while it stays hidden.',
          '⋯ menu, Delete — removes it for good.',
        ],
      },
      {
        title: 'Bring a piece back',
        steps: true,
        items: [
          'Search for it by name or code.',
          'Open the ⋯ menu and press Restore.',
          'Go to Products and check its price and stock.',
        ],
      },
    ],
    careful: ['Delete cannot be undone.'],
  },

  categories: {
    title: 'Categories',
    about: 'The main groups and sub-categories that products are sorted into.',
    sections: [
      {
        title: 'What you can do',
        items: [
          'Add Category — type a name at the top and press the button to make a main category.',
          'Add (inside a category) — makes a sub-category under it. Only one level of sub-categories is possible.',
          'Pencil — rename. Press Enter or the tick to save, Escape or the cross to cancel.',
          'Bin — delete.',
          'The grey text after a name (like /rings) is its fixed ID. It does not change when you rename.',
        ],
      },
      {
        title: 'After adding a category',
        steps: true,
        items: [
          'Go to Products.',
          'Edit each piece that belongs in it, choose the new Category and Sub-category, and save.',
        ],
      },
    ],
    careful: [
      'Deleting a main category also deletes all its sub-categories.',
      'Products are not deleted, but they stop showing under the removed category until you move them to another one.',
      'Ask the owner before deleting. Website menus, offers and combos may depend on a category.',
    ],
  },  collections: {
    title: 'Collections',
    about: 'Groups of products shown together on the website, at alkaif.in/collections/<name>. A product can be in many collections and still has one stock.',
    sections: [
      {
        title: 'Make a collection',
        steps: true,
        items: [
          'Press New collection. Type a name; the web address is made from it.',
          'Add a description and the SEO title and description (what Google shows).',
          'Press Create collection.',
        ],
      },
      {
        title: 'Products in a collection',
        items: [
          'Search — type a product name or SKU and press it to add it.',
          'New product here — opens the product form with this collection already ticked.',
          'Arrows — move a product up or down. The website shows them in this order.',
          'Cross — take a product out of the collection (it stays in the shop).',
          'Save products — saves the list. Sort A–Z and save — puts them in name order.',
        ],
      },
      {
        title: 'Other buttons',
        items: [
          'View — open the collection on the website.',
          'Hide / Show — take the collection off the website without deleting it.',
          'Delete — remove the collection. Its products stay in the shop.',
          'You can also tick collections inside each product form, on the Products page.',
        ],
      },
    ],
    careful: ['Products without a photo are hidden from the website, also inside collections.'],
  },


  pricing: {
    title: 'Bulk Pricing',
    about: 'Change the price or MRP of many products at once. Nothing changes until you press Save.',
    sections: [
      {
        title: '1. Choose products',
        items: [
          'Search by name or code, or filter by category, type and price range.',
          'Tick single rows, or the box at the top of the table to tick everything on that page.',
          '"Tick all matching" — ticks every product that fits your filters, on all pages.',
          '"Clear ticks" — removes all ticks. Check the "ticked" count: ticks stay even when you change filters.',
        ],
      },
      {
        title: '2. Say what to change',
        items: [
          'Selling price — leave as it is, set a fixed amount, or raise or lower by % or ₹.',
          'MRP — leave it, show a discount of % (the MRP is worked out for you), set an amount, raise, lower or remove it.',
          'Round to — nearest ₹1, ₹10, ₹50, or ending in 9.',
          'Work out new prices — fills the new figures in the table. This does not save.',
        ],
      },
      {
        title: '3. Check and save',
        steps: true,
        items: [
          'Look through the New price and New MRP columns. You can type over any figure.',
          'Fix rows marked in red. The MRP must be higher than the price.',
          'Press Save and read the confirmation (how many go up and down) before agreeing.',
          'If something is wrong, press "Undo last batch" at once.',
        ],
      },
    ],
    careful: [
      'Saved prices are live on the website immediately.',
      'Undo works only for the last batch, and is lost if you leave this page or refresh.',
      'A price change can move a piece into another class (Classic, Standard, Premium), which can change which offer applies to it.',
    ],
  },

  offers: {
    title: 'Offers',
    about: 'Discounts on a whole category, or on one price class inside it.',
    sections: [
      {
        title: 'The form',
        items: [
          'Category — which sub-category gets the offer.',
          'Class — all classes, or only Classic, Standard or Premium.',
          'Offer — a percentage off, or Buy 1 Get 1 Free.',
          'Percent off — from 1 to 90.',
          'Buy 1 Get 1 Free — the free one is the same piece, so at least two must be in stock.',
        ],
      },
      {
        title: 'Start an offer',
        steps: true,
        items: [
          'Choose category, class and offer, then press Add offer.',
          'The new offer is Off. Check it in the list.',
          'Press the Off button to switch it On. Customers see it now.',
          'Open the website and check one product in that category.',
          'To end it, press On to switch it Off.',
        ],
      },
      {
        title: 'Rules',
        items: [
          'Two offers cannot be On for the same category and class.',
          'If an "All classes" offer and a class offer are both On, pieces in that class get the class offer.',
          'Combo Offers never get these discounts.',
        ],
      },
    ],
    careful: [
      'On means real customers get the discount. Confirm with the owner first.',
      'There is no start or end date. Switch the offer Off yourself when it finishes.',
    ],
  },

  combos: {
    title: 'Combo Offers',
    about: 'Deals like "Any 4 earrings for ₹899", where the customer picks the pieces.',
    sections: [
      {
        title: 'Make a combo',
        steps: true,
        items: [
          'Press New combo.',
          'Fill Name, Number of pieces (1 to 20) and Price for all.',
          'Tick the categories the customer can choose from, or add single pieces by typing the SKU code and pressing Enter.',
          'Add a description and picture if you like. Without a picture, one of the pieces is shown.',
          'Position decides the order: smaller numbers come first.',
          'Tick or untick "Showing on the website", then press Save combo.',
        ],
      },
      {
        title: 'Buttons on each combo',
        items: [
          'Eye — hide from the website, or show it again.',
          'Pencil — edit.',
          'Two pages — duplicate. The copy starts hidden and is not saved until you press Save combo.',
          'Bin — delete.',
        ],
      },
      {
        title: 'Warnings',
        items: [
          'Red: not enough pieces in stock, so the combo is not showing. Add stock or add more categories or pieces.',
          'Yellow: the cheapest pieces cost less than the combo price, so a customer could pay more than buying one by one. Lower the price or change the choices.',
        ],
      },
    ],
    careful: [
      'A combo ticked "Showing on the website" is live as soon as you save.',
      'Deleting cannot be undone, and a customer who already has it in their bag can no longer buy it. Hide it instead if unsure.',
    ],
  },

  orders: {
    title: 'Orders',
    about: 'Every order — website, Amazon, Flipkart and Meesho: what was bought, where it goes, payment, shipping and refunds.',
    sections: [
      {
        title: 'Finding orders',
        items: [
          'Active / Cancelled / All — which list you are working on.',
          'Search — order number, marketplace order ID, customer name, phone or email.',
          'All statuses — show only one status.',
          'All channels — show only website, Amazon, Flipkart or Meesho orders.',
          'Export orders — one row per order for the list you see.',
          'Export pieces sold — one row per product for the list you see.',
        ],
      },
      {
        title: 'Statuses',
        items: [
          'Unfulfilled — new, not packed yet.',
          'Fulfilled — packed and the label is ready.',
          'Pickup Pending — booked with the courier, waiting for pickup.',
          'In Transit — with the courier.',
          'Delivered — reached the customer.',
          'Cancelled — stock goes back on the shelf at once.',
          'RTO — the parcel is coming back. Stock goes back only when you press Mark received.',
        ],
      },
      {
        title: 'On each order',
        items: [
          'Payment line — Paid or not, and the method. Check this before sending a parcel.',
          'Amazon / Flipkart / Meesho badge — a marketplace order, with its order ID.',
          'Coupon badge — the customer used this coupon.',
          'Items — product, size, quantity and amount.',
          'Address — "Pinned location" opens a map if the customer shared their location.',
          'Update — change the status. It saves as soon as you pick it.',
        ],
      },
      {
        title: 'Send an order',
        steps: true,
        items: [
          'Check payment, items, size and address.',
          'Pack it, then set the status to Fulfilled.',
          'Press Ship with Shipmozo. Or, if you booked the courier yourself, paste the AWB number and courier name and press Save. Either way it becomes Pickup Pending.',
          'If a Pickup button appears, press it to ask the courier to collect.',
          'Later press Track to see where the parcel is. It can move the status to In Transit, Delivered or RTO by itself. Press the AWB number to copy it.',
        ],
      },
      {
        title: 'RTO (parcel returned)',
        steps: true,
        items: [
          'The status becomes RTO (by tracking, or set it yourself).',
          'When the parcel is back in the shop and checked, press Mark received. Its pieces go back into stock, once.',
        ],
      },
      {
        title: 'Cancel and refund',
        steps: true,
        items: [
          'Choose Cancelled in Update. Stock goes back automatically.',
          'Open the Cancelled tab. It shows which refunds are owed.',
          'Send the money from Razorpay (or the way it was paid). This panel does not send money.',
          'Then press "Refund owed — mark sent". If pressed by mistake, press Refunded to undo.',
          'If it shows an AWB, check with the courier that the parcel is stopped.',
        ],
      },
    ],
    careful: [
      'Cancel only when sure. Do not change a cancelled order back to another status: its stock was already returned, and cancelling again would add the stock a second time.',
      'Press Mark received only when the RTO parcel is really back in the shop.',
      'Mark a refund as sent only after the money has really been sent.',
      'Customer names, phones and addresses are private. Do not share exported files.',
    ],
  },
  marketplace: {
    title: 'Marketplace Orders',
    about: 'Enter orders sold on Amazon, Flipkart and Meesho so the stock stays right for the website too.',
    sections: [
      {
        title: 'Enter an order',
        steps: true,
        items: [
          'Choose the platform and type its order ID exactly as the platform shows it.',
          'Pick the order date, the customer name and number (optional), and the amount the customer paid.',
          'Type each SKU and quantity. The product name and stock appear beside it when the SKU is right.',
          'Press Save order. The stock goes down at once and the order appears on the Orders page.',
        ],
      },
      {
        title: 'After that',
        items: [
          'Change its status, cancel it, or mark an RTO received on the Orders page (filter All channels → Amazon, etc.).',
          'Cancelling puts the stock back. An RTO puts it back only when you press Mark received.',
        ],
      },
    ],
    careful: [
      'The same platform order ID cannot be entered twice — the panel refuses it.',
      'A wrong SKU is refused. Check the SKU on the product if unsure.',
    ],
  },
  coupons: {
    title: 'Coupons',
    about: 'Codes customers type in the bag for a discount. The discount is always worked out on the server, so it cannot be faked.',
    sections: [
      {
        title: 'Make a coupon',
        steps: true,
        items: [
          'Press New coupon. Type a code (letters and numbers, e.g. WELCOME10).',
          'Choose % off or ₹ off and the amount. For % off you can set the most it can take off.',
          'Optional: minimum bag value, start and expiry date, total uses, uses per customer.',
          'Tick whether it also works on pieces already on offer, and on combo offers. If not ticked, those pieces keep their price and the coupon applies to the rest.',
          'Save.',
        ],
      },
      {
        title: 'On the list',
        items: [
          'Status — Live, Scheduled, Expired, Used up or Off.',
          'Used — how many orders used it, out of the total allowed.',
          'Switch — turn the coupon on or off at once.',
          'Pencil — edit. Bin — delete (only if never used).',
        ],
      },
    ],
    careful: [
      'A per-customer limit means only signed-in customers can use the coupon.',
      'A coupon that has been used cannot be deleted. Switch it off instead.',
    ],
  },


  customers: {
    title: 'Customers',
    about: 'People who have signed up on the website. This page is for viewing only.',
    sections: [
      {
        title: 'What you see',
        items: [
          'Total sign-ups, Joined this month, Have ordered — quick counts.',
          'Each row — name, email, phone, saved address, how they signed up, join date, number of orders, money spent and last order.',
          'Admin label — this account can log in to the admin panel.',
        ],
      },
      {
        title: 'What you can do',
        items: [
          'Search — by name, email or phone.',
          'Click a row that has orders — shows that customer\'s orders. Click again to close.',
          'Click an email or phone — opens your mail or phone app.',
          'Export customers — downloads the customers shown.',
          'Export all orders — downloads every order.',
        ],
      },
    ],
    careful: ['This is private information. Do not share exported files or use contacts for anything except shop work.'],
  },

  reviews: {
    title: 'Reviews',
    about: 'The shop reviews page (alkaif.in/reviews). Signed-in customers write a review with up to 4 photos. It is seen only by them and here until you approve it.',
    sections: [
      {
        title: 'Lists',
        items: [
          'Pending — waiting for you. Not on the website yet.',
          'Approved — live on the website.',
          'Rejected — not shown. You can still approve it later.',
          'Search — by customer name or words in the review.',
          'Press a photo to see it full size.',
        ],
      },
      {
        title: 'Buttons',
        items: [
          'Tick — approve: show it on the website.',
          'Ban — reject, or take an approved review off the website.',
          'Pin — show an approved review first. Press again to unpin.',
          'Bin — delete the review and its photos for good.',
        ],
      },
      {
        title: 'Daily check',
        steps: true,
        items: [
          'Open Pending.',
          'Approve genuine reviews. Reject anything rude, spam, or with private details (phone numbers, addresses) in the text or photos.',
          'Tell the owner about complaints.',
        ],
      },
    ],
    careful: ['Delete cannot be undone and removes the photos too. Reject is usually the better choice.'],
  },


  subscribers: {
    title: 'Subscribers',
    about: 'Email addresses of people who joined the newsletter.',
    sections: [
      {
        title: 'What you see',
        items: [
          'The number at the top is the total.',
          'Each row shows the email and the date they joined.',
          'This page is for viewing only. Emails are not sent from here.',
        ],
      },
    ],
    careful: ['Do not share these email addresses outside the shop.'],
  },

  settings: {
    title: 'Settings',
    about: 'Price classes and delivery charges. Each box has its own Save button.',
    sections: [
      {
        title: 'Jewellery sections',
        items: [
          'Classic is under — pieces cheaper than this are Classic.',
          'Premium is above — pieces dearer than this are Premium. Everything between is Standard.',
          'Save sections — saves these two numbers.',
        ],
      },
      {
        title: 'Delivery charges',
        items: [
          'Ask the courier for a live rate — the customer pays the real cost for their pin code.',
          'Fallback rate — used if the courier does not answer, or on every order when live rate is off.',
          'Cash on delivery charge — extra on COD orders. Keep 0 with live rates, or the customer pays it twice.',
          'Free delivery above — orders of this value or more ship free. 0 switches it off.',
          'Handling added to each quote — extra for packing. 0 adds nothing.',
          'Save — saves the delivery charges.',
        ],
      },
    ],
    careful: [
      'These change what real customers pay. Change only if the owner asks.',
      'Changing the section limits moves products between classes, and can change which offers apply.',
      'Orders already placed keep the old charges.',
    ],
  },
} satisfies Record<string, Guide>;
