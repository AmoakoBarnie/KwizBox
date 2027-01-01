import CampusHeader from '../components/CampusHeader.jsx'
import { useNavigate } from 'react-router-dom'

export default function PrivacyPolicy() {
  const nav = useNavigate()
  return (
    <div className="policy-page">
      <button type="button" className="back" onClick={() => nav('/')}>‹ Home</button>
      <CampusHeader title="Privacy Policy" icon="shield" policy>
        <p className="policy-sub">KwizBox. Last updated 31 December 2026</p>
      </CampusHeader>

      <div className="policy-body">
        <section className="policy-section">
          <h2 className="policy-h2">1. Who we are</h2>
          <p>
            KwizBox is a free educational quiz app for Ghanaian learners from Primary 4
            through SHS 3. An independent developer operates it. We do not represent a
            government agency, school, or commercial entity, and we are not affiliated with
            or endorsed by NaCCA.
          </p>
        </section>

        <section className="policy-section">
          <h2 className="policy-h2">2. The two ways to use the app</h2>
          <p>
            KwizBox has two modes, and they store different things. This section is the
            quickest way to see what happens to your data.
          </p>
          <ul className="policy-list">
            <li>
              <strong>Guest mode</strong> (Play as Guest): you do not create a password and
              you do not need to give a real name. Starting a guest session does create a
              record on our server with your nickname, class level and any optional details
              you provide. We save online guest progress separately from registered accounts.
              Signing up does not transfer your guest scores.
            </li>
            <li>
              <strong>Registered mode</strong> (Sign up): you choose a nickname and a
              password. Your record also stores a hashed password. Age and sex are optional.
            </li>
          </ul>
        </section>

        <section className="policy-section">
          <h2 className="policy-h2">3. What data we collect</h2>
          <p>We collect the following, and only the following:</p>
          <ul className="policy-list">
            <li>
              <strong>Nickname:</strong> whatever you type. It appears on the leaderboard if
              you play while signed in. We do not ask for, and cannot verify, your real name.
            </li>
            <li>
              <strong>Password hash</strong> (registered accounts only): your password is run
              through bcrypt and only the hash is stored. We cannot read it, and we will never
              ask for it outside the login form.
            </li>
            <li>
              <strong>Age:</strong> optional, a number between 5 and 99 chosen from a dropdown.
              It is not verified and is not used to identify you.
            </li>
            <li>
              <strong>Sex:</strong> optional, one of Male, Female, or Other. It is not verified
              and is not used for profiling.
            </li>
            <li>
              <strong>Class level:</strong> for example B7 or S2, so the app can serve the right
              questions.
            </li>
            <li>
              <strong>School code:</strong> optional, only if your school gave you one.
            </li>
            <li>
              <strong>IP address:</strong> used to limit repeated requests and prevent abuse.
              Older accounts may also have a previously recorded IP address. It is not used for advertising or profiling.
            </li>
            <li>
              <strong>Gameplay data:</strong> quiz results, scores, streaks, accuracy, and earned
              badges, so your progress and the leaderboard work.
            </li>
            <li>
              <strong>Session token:</strong> a signed JWT in an HttpOnly, Secure, SameSite=Strict
              cookie named <code>kwizbox_access</code>. It keeps you signed in and JavaScript
              cannot read it. Regular users and guest sessions expire after 30 days. Admin panel
              tokens are stored separately and expire after 2 hours. Logging out or clearing
              cookies removes the session immediately.
            </li>
          </ul>
        </section>

        <section className="policy-section">
          <h2 className="policy-h2">4. What we do not collect</h2>
          <ul className="policy-list">
            <li>
              Only one essential first-party cookie is set: the HttpOnly session cookie described
              in section 3. We do not use analytics, advertising, tracking, or third-party cookies.
            </li>
            <li>
              No analytics, advertising, or tracking scripts (Google Analytics, Meta Pixel,
              Mixpanel, Hotjar, Segment, and similar) are loaded.
            </li>
            <li>
              No third-party service worker or tracking SDK is registered. The app's own service
              worker saves only public app files for offline reopening. Authentication, account
              data, admin data, and official quiz API responses are excluded. Saved practice stays
              on this device and is not uploaded.
            </li>
            <li>
              No device fingerprinting, cross-site tracking, location data, or browsing history.
            </li>
            <li>
              We do not ask for your email address, phone number or government ID. Keep these details out of chat.
            </li>
            <li>
              We do not sell, rent, or share personal data with third parties, and we use no
              external data processors.
            </li>
          </ul>
        </section>

        <section className="policy-section">
          <h2 className="policy-h2">5. How we use your data</h2>
          <p>
            Your data is used only to operate the app: to authenticate you, save and show your
            quiz progress, compute leaderboard rankings, deliver duel messages and award badges. It is never used for
            marketing, advertising, profiling, or any purpose beyond running the app for you.
          </p>
        </section>

        <section className="policy-section">
          <h2 className="policy-h2">6. Data storage and retention</h2>
          <p>
            During a live duel, the server saves your choices and timing so you can
            resume with the same player. It clears this temporary record when you submit
            your result or delete your account. After a code expires, the next duel
            start or resume clears expired records.
          </p>
          <p>
            Duel chat is optional. Only the host and the first other player can exchange
            preset replies. Share a code only with someone you know. Mute hides
            the conversation on this device. It does not delete messages for the other player.
            The server keeps up to 30 recent messages in memory for up to 30 minutes.
            Access ends five minutes after the duel finishes or when the code expires,
            whichever comes first. Restarting the server clears chat.
          </p>
          <p>
            Blocking stops chat between the two accounts across duels. We store the account
            IDs for this purpose. Reporting also records the report time. Staff who manage
            accounts can see the reported player ID, guest status, report count and latest report
            date. Reports contain no chat messages. Deleting either account removes the
            corresponding block and report. The family switch only affects this browser.
          </p>
          <p>
            When you report a question after an online quiz, we check that you finished that round.
            Staff who manage questions can see the question as issued, the reason you chose and
            the date. We leave your name, player ID, round ID, answer and score out of the report.
            It stays in the question review history after account deletion.
          </p>
          <p>
            Account and quiz data is stored in a SQLite database on the server that hosts the app. It stays with
            the app's own hosting and is not shared externally. A move to a hosted database is
            not part of the current release plan; this section will be updated if that changes.
          </p>
          <p>
            Guest records are lightweight and can be removed by deleting the guest session
            (section 8). There is no automatic expiry, so deleting a record is the reliable way
            to have it removed.
          </p>
        </section>

        <section className="policy-section">
          <h2 className="policy-h2">7. Children's privacy</h2>
          <p>
            The app is designed for learners as young as Primary 4 (about 9 years old). We keep
            collection to a minimum: a self-chosen nickname, an optional age and sex, a class
            level, and an IP address. We do not seek to identify, contact, or profile minors, and
            we run no advertising or analytics.
          </p>
          <p>
            If you are a parent or guardian with a question about your child's data, contact the
            operator using section 10.
          </p>
        </section>

        <section className="policy-section">
          <h2 className="policy-h2">8. Your rights and how to exercise them</h2>
          <p>You can do all of the following at any time:</p>
          <ul className="policy-list">
            <li>
              <strong>See your data:</strong> your nickname, class, age, sex, scores, and quiz
              history are visible in the app under your profile.
            </li>
            <li>
              <strong>Delete your account and all associated data:</strong> this is available in
              the app's settings. Registered accounts must confirm their password; guest accounts
              can be deleted without one. Deletion removes your progress, badges, and quiz history
              along with the account.
            </li>
            <li>
              <strong>Withdraw consent:</strong> simply stop using the app, or log out to clear
              your session cookie.
            </li>
          </ul>
        </section>

        <section className="policy-section">
          <h2 className="policy-h2">9. Changes to this policy</h2>
          <p>
            We may update this policy from time to time. The date at the top shows the latest
            revision. Material changes will be noted here; you do not need to take any action to
            continue using the app.
          </p>
        </section>

        <section className="policy-section">
          <h2 className="policy-h2">10. Contact</h2>
          <p>
            Questions or concerns about this Privacy Policy or your data should go to the operator
            at <strong>amoakobarnie@gmail.com</strong>. The app is KwizBox, Ghana STEM Trivia.
            This policy is governed by the laws of Ghana to the extent applicable to a free
            educational tool.
          </p>
        </section>
      </div>

      <div className="policy-nav">
        <button type="button" className="back" onClick={() => nav('/')}>← Back to app</button>
      </div>
    </div>
  )
}