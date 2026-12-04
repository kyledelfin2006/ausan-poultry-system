package kyle.poultry.identity.api.demo;

import kyle.poultry.identity.api.model.Actor;

/**
 * The two demo users, handed to every {@link DemoSeedStep} so seeded records are attributed to real accounts.
 *
 * @param owner     the demo owner
 * @param assistant the demo assistant
 */
public record DemoAccounts(Actor owner, Actor assistant) {}
