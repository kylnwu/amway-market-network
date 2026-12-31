/// <reference path="../pb_data/types.d.ts" />
migrate((app) => {
  const notifications = app.findCollectionByNameOrId('notifications');
  notifications.fields.add(
    new AutodateField({
      name: 'created',
      onCreate: true,
      onUpdate: false,
    }),
  );
  app.save(notifications);

  // Existing rows predate the created field; give them a timestamp so sorting
  // by -created returns a stable order instead of nulls.
  app.db().newQuery("UPDATE notifications SET created = datetime('now') WHERE created IS NULL OR created = ''").execute();
}, (app) => {
  const notifications = app.findCollectionByNameOrId('notifications');
  notifications.fields.removeByName('created');
  app.save(notifications);
});
