import CampusHeader from '../components/CampusHeader.jsx'
import { useNavigate } from 'react-router-dom'

export default function CookiePolicy() {
  const nav = useNavigate()
  return (
    <div className="policy-page">
      <button type="button" className="back" onClick={() => nav('/')}>‹ Home</button>
      <CampusHeader title="Cookies and Tracking Policy" icon="shield" policy>
        <p className="policy-sub">KwizBox. Last updated 29 December 2026</p>
      </CampusHeader>

      <div className="policy-body">
        <section className="policy-section">
          <h2 className="policy-h2">1. Summary</h2>
          <p>
            This app sets one essential first-party cookie. It keeps you signed in, and
            section 3 describes it. KwizBox does not use tracking cookies, analytics cookies,
            advertising cookies, or third-party cookies, and it does not load third-party
            tracking scripts. It also uses your browser's own storage for a few functional
            values, which section 5 lists.
          </p>
        </section>

        <section className="policy-section">
          <h2 className="policy-h2">2. What a cookie is</h2>
          <p>
            A cookie is a small piece of data that a website stores in your browser and that
            the browser sends back to that website with later requests. Sites use cookies to
            remember a login, count visitors, show relevant ads, and follow behaviour across
            sites. KwizBox uses a cookie only for the first of those.
          </p>
        </section>

        <section className="policy-section">
          <h2 className="policy-h2">3. The one cookie we use</h2>
          <p>
            When you sign up, log in, or start a guest session, the server sets a single
            first-party cookie named <code>kwizbox_access</code>. It holds a signed session
            token (JWT) and exists only to keep you signed in.
          </p>
          <ul className="policy-list">
            <li>
              <strong>Purpose:</strong> authentication. Without it the app cannot tell which
              account or guest session is yours.
            </li>
            <li>
              <strong>HttpOnly:</strong> JavaScript cannot read it, which helps protect the
              session from cross-site scripting.
            </li>
            <li>
              <strong>Secure and SameSite=Strict:</strong> it is sent only over HTTPS and is
              not attached to cross-site requests.
            </li>
            <li>
              <strong>Expiry:</strong> 30 days for registered users and guest sessions.
              Logging out, or clearing cookies in your browser, removes it immediately.
            </li>
            <li>
              <strong>No tracking:</strong> it is not used for analytics, advertising,
              profiling, or any purpose other than keeping you signed in.
            </li>
          </ul>
        </section>

        <section className="policy-section">
          <h2 className="policy-h2">4. Cookies we do not use</h2>
          <ul className="policy-list">
            <li>
              <strong>No analytics cookies:</strong> no Google Analytics, Meta Pixel,
              Mixpanel, Hotjar, Segment, or similar service.
            </li>
            <li>
              <strong>No advertising or marketing cookies:</strong> we do not serve ads and
              do not track you for advertising purposes.
            </li>
            <li>
              <strong>No third-party cookies:</strong> no external service is given access
              to set cookies in your browser through this app.
            </li>
            <li>
              <strong>No tracking or fingerprinting:</strong> we do not use device
              fingerprinting, cross-site tracking, or any technique that identifies you
              across websites.
            </li>
            <li>
              <strong>No service worker tracking:</strong> the app's own service worker saves
              public app files for offline reopening. It does not cache sign-in responses,
              account data, admin data, or official quiz API responses.
            </li>
          </ul>
        </section>

        <section className="policy-section">
          <h2 className="policy-h2">5. Browser storage we do use (not cookies)</h2>
          <p>
            The app uses <code>localStorage</code>, a separate browser mechanism that is
            never sent to a server automatically, for purely functional purposes. It is not a
            cookie. The app stores these values on your device:
          </p>
          <ul className="policy-list">
            <li>
              <code>kwizbox_last_result</code> and <code>kwizbox_last_cfg</code>: your most
              recent quiz outcome and the settings used, kept so a refresh does not lose them.
              They are your own result data.
            </li>
            <li>
              <code>kwizbox_badges</code> and <code>kwizbox_badges_owner</code> keep
              locally earned badges linked to your account until you sign out.
            </li>
            <li>
              <code>stem_mode</code>, with <code>app_mode</code> as a fallback auto-detected
              colour mode: whether you prefer dark or light mode, so the app remembers your
              choice.
            </li>
            <li>
              <code>kwizbox_audio_v1</code>: your game music and effects preferences,
              including volume, mute and quiet mode. <code>stem_mute</code> keeps your
              mute choice compatible with older KwizBox versions. Listening recordings
              use their own playback controls.
            </li>
            <li>
              <code>kwizbox:duel-chat-disabled</code> remembers when you disable duel replies
              for this browser. Session storage remembers mute and read status for each
              duel. These settings contain no messages.
            </li>
            <li>
              <code>kwiz_shop_theme</code>: the colour theme selected in the Theme Shop,
              remembered on this device.
            </li>
            <li>
              <code>ghana_admin_token</code> and <code>ghana_admin_info</code>: only for admin
              accounts. The token expires after 2 hours.
            </li>
          </ul>
          <p>
            The login session is not stored in <code>localStorage</code>; it lives in the
            HttpOnly cookie described in section 3. None of this data is sent to third parties.
            The server saves online quiz progress for guests and registered users.
            Guest scores stay off public leaderboards and do not transfer at signup.
            Offline Practice results stay on this device.
          </p>
        </section>

        <section className="policy-section">
          <h2 className="policy-h2">6. Offline practice storage</h2>
          <p>
            The offline-practice feature can keep several packs of practice questions — one
            per class and subject — on your device so you can use them without a connection.
            It stores them in your browser's IndexedDB under the database name{' '}
            <code>kwizbox-offline-practice</code>, with a <code>localStorage</code> copy at{' '}
            <code>kwizbox_offline_library</code> as a fallback where IndexedDB is unavailable
            (packs saved by older versions under <code>kwizbox_offline_practice_pack</code> are
            migrated into the library). Question diagrams may be cached in your browser's
            Cache Storage under <code>kwizbox-offline-media</code>.
          </p>
          <p>
            If you play the background music, your browser can keep the public theme song
            in <code>kwizbox-game-music-v1</code> for offline use. Clearing site data removes it.
          </p>
          <p>
            The public app shell uses a separate, versioned cache beginning with{' '}
            <code>kwizbox-shell-v1-</code>. Once it is ready, saved practice can reopen without
            a connection. Offline practice does not sign you in or upload results. The Settings page's{' '}
            <b>Clear Cache</b> button removes downloaded practice and preferences; it keeps the
            public app files available. Clearing this site's browser data also removes the app shell,
            so you will need to visit online again.
          </p>
          <p>
            Alongside the question content, the library keeps your local practice history
            (scores per pack) and your download preferences (Wi-Fi only, low-data mode and
            pack size) on this device only. No personal data is added to it, and it is never
            uploaded anywhere.
          </p>
        </section>

        <section className="policy-section">
          <h2 className="policy-h2">7. Server-side data</h2>
          <p>
            Quiz results, streaks, and badges are stored on the app's server so your progress
            is saved and the leaderboard works. This is not a cookie and is not shared
            externally. The Privacy Policy covers what is stored and how.
          </p>
        </section>

        <section className="policy-section">
          <h2 className="policy-h2">8. Managing cookies and browser storage</h2>
          <p>
            You can clear the app's cookies and storage at any time through your browser's
            settings, usually under Site settings or Storage. Doing so logs you out, because
            the session cookie is removed. It also clears your last quiz result, badge cache,
            and offline practice pack from the browser. Any server-side progress stays on the
            server. Theme and sound preferences return to their defaults.
          </p>
          <p>
            The app's Settings page also has a Clear Cache button for its local data. Clearing
            browser storage does not affect other websites, and you control it.
          </p>
        </section>

        <section className="policy-section">
          <h2 className="policy-h2">9. Why we use only one essential cookie</h2>
          <p>
            This is a free, lightweight educational tool for learners, including children. We
            keep cookies to the single value needed to keep a session signed in, and we
            deliberately avoid analytics, advertising, and cross-site tracking. That keeps the
            app working while minimising privacy risk and the data protection burden for a
            tool used by minors.
          </p>
        </section>

        <section className="policy-section">
          <h2 className="policy-h2">10. Updates to this policy</h2>
          <p>
            This policy may be updated from time to time. The date at the top reflects the most
            recent revision. Any change that introduces new cookies or tracking would be noted
            here.
          </p>
        </section>

        <section className="policy-section">
          <h2 className="policy-h2">11. Contact</h2>
          <p>
            Questions about this Cookies and Tracking Policy can go to the operator at{' '}
            <strong>amoakobarnie@gmail.com</strong>. The app is KwizBox, Ghana STEM Trivia.
          </p>
        </section>
      </div>

      <div className="policy-nav">
        <button type="button" className="back" onClick={() => nav('/')}>← Back to app</button>
      </div>
    </div>
  )
}
