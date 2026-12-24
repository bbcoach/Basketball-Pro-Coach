import { tx } from './i18n'
export const INFO = {
  about: {
    title: tx('About this project'),
    blocks: [
      ['', tx('I coach a youth team myself, and I was looking for something fast enough for everyday practice: draw a play, animate it, show it — and keep the box score during the game. Nothing I found really fit, so I built it.')],
      [tx('A spare-time project'), tx('This app was built in my free time, next to practices, games and a day job. There is no company and no team behind it — it is a tool I made for myself and then made available to other coaches.')],
      [tx('For other coaches'), tx('If it helps you in the gym, that makes my day. Feedback, feature wishes and bug reports are always welcome — a lot of what is in here came from exactly that.')],
      [tx('Support'), tx('The app is free and stays free. If you would like to support its development, use the donate button on the start screen.')],
    ],
  },
  imprint: {
    title: tx('Legal notice'),
    blocks: [
      [tx('Information pursuant to § 5 TMG'), tx('Ralph Arnold, St. Norbert Straße 1a, 67677 Enkenbach-Alsenborn, Germany')],
      [tx('Contact'), tx('Email: info@basketballprocoach.com')],
      [tx('Responsible for the content'), tx('Ralph Arnold, address as above.')],
      [tx('Note'), tx('A private, non-commercial spare-time project. No goods or services are sold; voluntary donations are not payment for a service.')],
    ],
  },
  privacy: {
    title: tx('Privacy'),
    blocks: [
      [tx('No data collection'), tx('This app collects no personal data. There are no accounts, no tracking, no analytics, no ads. Nothing is shared with third parties, except what you explicitly choose to send via cloud sync (see below).')],
      [tx('Everything stays on your device'), tx('Plays, roster and game stats are stored only locally in your browser (localStorage). They never leave your device unless you turn on cloud sync yourself. Clearing your browser data also deletes them.')],
      [tx('Exports'), tx('Images, videos and CSV files are generated directly on your device. Whether and with whom you share them is entirely up to you.')],
      [tx('Sync devices'), tx('Sending your data to another phone or tablet shows it as a QR code (or a short sequence of them) that the other device scans — it is never uploaded anywhere, and I cannot see it.')],
      [tx('Cloud sync (optional)'), tx('Off by default. If you turn it on, your data is encrypted on your device before it ever leaves it and stored, still encrypted, on a server so your other devices can pull it down. It is decrypted only on your own devices, using a key that is generated on your device and never sent anywhere — without that key the stored data cannot be read, including by me.')],
      [tx('Donations'), tx('Tapping the donate button opens the payment provider (PayPal) in a new tab, where their privacy policy applies.')],
    ],
  },
}

export const HINTS = {
  move: tx('Drag players and ball freely (sets the start positions)'),
  cut: tx('Drag from a player — the cut runs in the selected step'),
  dribble: tx('Drag from a player to draw a dribble'),
  screen: tx('Drag a path — ends with a screen bar'),
  pass: tx('Drag from the ball to a team-mate — he then carries it'),
  handoff: tx('Drag from whoever moves, carrier or receiver — the ball changes hands'),
  shot: tx('Drag from the ball to the rim — the shot releases the ball'),
  layup: tx('Drag from the ball carrier towards the basket — he drives and lays it up'),
  rebound: tx('Drag from a player to where the ball comes down — he takes it'),
  addOff: tx('Tap to add offense — tool stays on'),
  addDef: tx('Tap to add defenders — tool stays on'),
  addCone: tx('Tap to drop cones — tool stays on'),
  addBall: tx('Tap to add balls — tool stays on'),
  draw: tx('Draw on the court — zones, arrows, lines. Stays in this step unless you pick all steps'),
  text: tx('Tap the court to place a label, then type'),
  erase: tx('Tap to remove this step\'s path, again to remove the player'),
}
