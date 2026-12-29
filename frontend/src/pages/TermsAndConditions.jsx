import CampusHeader from '../components/CampusHeader.jsx'
import { useNavigate } from 'react-router-dom'

export default function TermsAndConditions() {
  const nav = useNavigate()
  return (
    <div className="policy-page">
      <button type="button" className="back" onClick={() => nav('/')}>‹ Home</button>
      <CampusHeader title="Terms and Conditions" icon="shield" policy>
        <p className="policy-sub">KwizBox. Last updated 28 December 2026</p>
      </CampusHeader>

      <div className="policy-body">
        <section className="policy-section">
          <h2 className="policy-h2">1. Acceptance of terms</h2>
          <p>
            By using KwizBox (the "App"), you accept these Terms and Conditions. If you do not
            accept them, do not use the App. If you are under 18, confirm that a parent or
            guardian has reviewed these terms with you.
          </p>
        </section>

        <section className="policy-section">
          <h2 className="policy-h2">2. The service</h2>
          <p>
            KwizBox is a free, curriculum-aligned quiz app for Ghanaian learners from Primary 4
            (B4) to SHS 3 (S3). It follows the NaCCA curriculum where applicable and covers
            Science, Mathematics, and Computing, along with a wider range of basic-school and
            senior-high subjects.
          </p>
          <p>
            There is no paid tier, no advertising, and no in-app purchase.
          </p>
        </section>

        <section className="policy-section">
          <h2 className="policy-h2">3. Eligibility and age</h2>
          <p>
            The App is for learners, teachers, and anyone interested in Ghanaian education. You
            can use it in guest mode at any age. When you register, or start a guest session,
            you may choose an age between 5 and 99. That choice is not verified and does not gate
            access to any part of the App.
          </p>
        </section>

        <section className="policy-section">
          <h2 className="policy-h2">4. User accounts</h2>
          <p>
            When you register you choose a nickname and a password. Keep your password
            confidential. You agree not to create more than one account to manipulate the
            leaderboard, use an offensive, deceptive, or impersonating nickname, or share your
            credentials with others.
          </p>
          <p>
            The operator may remove any account or leaderboard entry that breaches these terms.
          </p>
        </section>

        <section className="policy-section">
          <h2 className="policy-h2">5. Guest usage</h2>
          <p>
            You can use the App without an account, and a guest session needs no password.
            Starting a guest session creates a server record with your nickname, class and any
            optional details you provide. Online guest scores stay off public leaderboards
            and do not transfer when you sign up. See the Privacy Policy for details.
          </p>
        </section>

        <section className="policy-section">
          <h2 className="policy-h2">6. Your data</h2>
          <p>
            What we collect, how long we keep it, and how to delete your account are in the
            Privacy Policy and the Cookies and Tracking Policy. Both form part of these terms,
            and using the App means you agree to them.
          </p>
        </section>

        <section className="policy-section">
          <h2 className="policy-h2">7. Academic integrity</h2>
          <p>
            The App is a learning and practice tool. Use it to learn and revise. Using it to gain
            an unfair advantage in a formal school assessment is outside its intended use, and
            that is your responsibility.
          </p>
        </section>

        <section className="policy-section">
          <h2 className="policy-h2">8. Content and copyright</h2>
          <p>
            Quiz questions, explanations, and the app design belong to the app operator. They are
            provided for educational use. You may not reproduce the full question bank, rebrand
            the App, or resell it without permission.
          </p>
          <p>
            NaCCA references are for alignment only. The App is not affiliated with, endorsed by,
            or sponsored by NaCCA or the Government of Ghana.
          </p>
        </section>

        <section className="policy-section">
          <h2 className="policy-h2">9. Disclaimer of warranties</h2>
          <p>
            The App is provided "as is" and "as available" for educational purposes, without
            warranty of any kind, express or implied. That includes accuracy, completeness, fitness
            for a particular purpose, and non-infringement. Quiz content is prepared to the best of
            the operator's ability, but it is not a substitute for formal curriculum materials or
            teacher instruction.
          </p>
        </section>

        <section className="policy-section">
          <h2 className="policy-h2">10. Limitation of liability</h2>
          <p>
            To the fullest extent permitted by law, the operator is not liable for indirect,
            incidental, special, or consequential loss or damage from your use of the App, including
            loss of scores, progress, or data, even if advised of the possibility.
          </p>
        </section>

        <section className="policy-section">
          <h2 className="policy-h2">11. Termination and account deletion</h2>
          <p>
            You may stop using the App at any time, which ends your right to use it. The operator
            may also terminate your use at any time, with or without notice, for a breach of these
            terms or for operational reasons.
          </p>
          <p>
            You can delete your account from the app's settings at any time. Deletion removes your
            progress, badges, and quiz history along with the account.
          </p>
        </section>

        <section className="policy-section">
          <h2 className="policy-h2">12. Changes to these terms</h2>
          <p>
            The terms may be updated from time to time. The date at the top shows the latest
            revision. Continued use after a change means you accept the updated terms.
          </p>
        </section>

        <section className="policy-section">
          <h2 className="policy-h2">13. Governing law</h2>
          <p>
            These terms are governed by the laws of Ghana. Disputes are resolved in the courts of
            Ghana to the extent a court has jurisdiction.
          </p>
        </section>

        <section className="policy-section">
          <h2 className="policy-h2">14. Contact</h2>
          <p>
            Questions about these terms, the Privacy Policy, or the App itself can go to the
            operator at <strong>amoakobarnie@gmail.com</strong>. The app is KwizBox, Ghana STEM
            Trivia.
          </p>
          <p>
            We aim to answer reasonable inquiries in a reasonable time. This channel is for app
            questions only. For account deletion, use Settings inside the App.
          </p>
        </section>
      </div>

      <div className="policy-nav">
        <button type="button" className="back" onClick={() => nav('/')}>← Back to app</button>
      </div>
    </div>
  )
}