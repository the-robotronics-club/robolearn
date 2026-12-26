import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { useTitle } from "../ui";

const CHANGED = "26 December 2026";
const Page = ({ title, children }: { title: string; children: ReactNode }) => {
  useTitle(title);
  return <article className="rules"><h1>{title}</h1>{children}<p className="muted">Last changed on {CHANGED}.</p></article>;
};
const Club = () => <a href="https://github.com/the-robotronics-club">The Robotronics Club, IIT Mandi</a>;

/** Every line here has to be true. Whoever stores something new, or calls another site, changes this page too. */
export function Privacy() {
  return (
    <Page title="Privacy">
      <p className="lead">This site belongs to <Club />. It has no advertisements, sells nothing and follows nobody around. Here is what it does keep.</p>
      <h2>Without an account</h2>
      <p>Your ticks, your challenge code and your choice of light or dark stay in your own browser. We count how often each page is opened, as a total for the day, and don’t record who opened it.</p>
      <h2>With an account</h2>
      <p>We keep your username, the name you chose, your password in a scrambled form that we can’t read back, what you ticked off and when, and whatever you post: questions, answers, gallery entries, groups and tutorials with their pictures.</p>
      <ul>
        <li>Everyone sees what you post, with your name beside it.</li>
        <li>The members of a study group see your name and what you finished in the path of that group.</li>
        <li>The club’s instructors and admins see everyone’s progress, and suggestions with the name of the sender if they were signed in.</li>
      </ul>
      <h2>If you sign in with Google</h2>
      <p>Google tells us your name, a number that stands for your Google account, and the address of your profile picture. We suggest the name to you, keep the number to recognise you next time, and don’t keep the rest. We never ask for your email address, contacts or files, we use the number for nothing but signing you in, and we don’t pass any of it on. You can disconnect Google on <Link to="/account">your account page</Link>, once you have set a password.</p>
      <h2>Cookies</h2>
      <p>One cookie keeps you signed in. Two more exist for a few minutes while you sign in with Google. That’s the whole jar.</p>
      <h2>Other sites</h2>
      <p>Videos and their pictures come from YouTube, book covers from Google Books, gallery pictures from the site they are on, and the Python for the challenges from jsDelivr. Your browser contacts those sites when it shows them, and their own rules apply there. The same goes for every tutorial that you open.</p>
      <h2>On the server</h2>
      <p>Like most servers, ours writes down each request with the internet address it came from, to find faults and stop abuse. New lines push out the old ones. The database is copied every day, and the last 14 copies are kept.</p>
      <h2>Changing or deleting it</h2>
      <p>You can take back your posts yourself. To delete your whole account, ask an admin of the club. Your progress and everything you posted go with it, along with the answers under your questions, and two weeks later it has left the backups too.</p>
    </Page>
  );
}

export function Terms() {
  return (
    <Page title="Terms">
      <p className="lead">The short version: be kind, be careful with the robots, and enjoy yourself. The site is free, and run by the students of <Club />.</p>
      <h2>Your account</h2>
      <p>Keep your password to yourself, and don’t use somebody else’s account. You don’t need one to read, watch and solve.</p>
      <h2>What you post</h2>
      <p>It stays yours. By posting it, you let us show it on this site. Only post what you made or may share, and nothing that is unlawful, hurtful or an advertisement. Instructors can remove posts, and admins can suspend an account that keeps ignoring this.</p>
      <h2>What we link to</h2>
      <p>The tutorials, videos and books belong to the people who made them, and their own terms apply. We choose them with care, but we didn’t make them and can’t promise that they are right, or still there tomorrow.</p>
      <h2>Real robots</h2>
      <p>Motors pinch, batteries burn and propellers cut. Follow the instructions of the maker, the rules of your lab and the law where you fly or drive, and get help when you aren’t sure. What you build, and what it then does, is your own responsibility.</p>
      <h2>No promises</h2>
      <p>We do our best to keep the site running and your progress safe, but it comes as it is, without a guarantee. If these terms change, the date below changes too.</p>
      <p>What we keep about you is on the page about <Link to="/privacy">privacy</Link>.</p>
    </Page>
  );
}
