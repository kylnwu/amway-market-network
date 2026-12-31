/// <reference path="../pb_data/types.d.ts" />
migrate((app) => {
  const members = app.findCollectionByNameOrId('members');
  members.fields.add(
    new AutodateField({
      name: 'created',
      onCreate: true,
      onUpdate: false,
    }),
  );
  app.save(members);

  // Existing members were created before this field existed. joined_at is the
  // closest immutable-ish timestamp available for backfilling.
  app.db().newQuery("UPDATE members SET created = joined_at WHERE created IS NULL OR created = ''").execute();
}, (app) => {
  const members = app.findCollectionByNameOrId('members');
  members.fields.removeByName('created');
  app.save(members);
});
