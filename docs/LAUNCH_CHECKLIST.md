# Launch checklist

Copy the right section into an issue before each milestone. **One unchecked box means no launch.** Write who checked it and when, and add a link as evidence.

The numbers refer to [WORK_PACKAGES.md](WORK_PACKAGES.md).

## Before the pilot

### It works

- [ ] CI is green on the exact version being released
- [ ] A 10-minute conversation works on iPhone, Android and desktop, including one network drop (1.1)
- [ ] The production address passes the smoke test (1.4)
- [ ] A rollback has been practised (1.4)

### People are safe

- [ ] Two native speakers have approved every offline phrase in the languages offered (1.8)
- [ ] The app says it is not for medical or legal decisions, and is for people aged 18 or older (1.7)
- [ ] There is a simple way to tell the other person that speech is being translated (1.7)

### Data is safe

- [ ] The privacy policy and terms are approved and linked at sign-in (1.7)
- [ ] Deleting an account removes everything, and this has been tested (1.7)
- [ ] The database rules tests pass, and the rules and index are deployed (1.3, 1.4)
- [ ] The Gemini API uses the paid tier (1.4)
- [ ] The browser key is restricted and App Check is enforced (1.6)

### Costs are under control

- [ ] Session and daily limits work (1.2)
- [ ] A budget alert has reached a person in a test (1.2)

### We will notice problems

- [ ] A test failure alerted a person within 5 minutes (1.5)
- [ ] Someone is responsible for alerts, and users know how to reach the team (1.5)

## Before the public launch

- [ ] Everything above is still true
- [ ] The pilot met the reliability targets in the [roadmap](ROADMAP.md) for four weeks in a row
- [ ] The five problems pilot users reported most often are fixed
- [ ] The eight browser journeys pass in CI (2.1)
- [ ] Verba runs on two servers, and stopping one does not end conversations (2.3)
- [ ] The accessibility review has no open failures (2.4)
- [ ] The speed targets are met on a mid-range phone (2.5)
- [ ] `main` is protected, and security alerts are on (2.6)
- [ ] Link previews work with the final domain (2.7)
- [ ] The expected cost for 10 times the pilot's users fits the budget

## After each release

- [ ] The smoke test passed in production
- [ ] Errors, failed sessions and costs were checked after one hour and after one day
- [ ] `CHANGELOG.md` is up to date and the version is tagged
