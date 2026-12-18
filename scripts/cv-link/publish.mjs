// CV link (opt-in: profile.cvLink.enabled): some forms ask for a link to the CV, not a file.
// Publishes one CV PDF on your own static website, deployed from a git repo on every push (profile.cvLink.siteRepo, baseUrl).
//   URL: <baseUrl>/cv/<random code>/<fileName>
//   - one link per application; a newer CV for the same application replaces the file and keeps the same link;
//   - not linked from the site; hide /cv/* from search engines on your host;
//   - «Remove the link» deletes the file from the site (a new push).
// State: content/_state/cv-links.json. Git commands run one at a time; the app never touches any other file of the site.
