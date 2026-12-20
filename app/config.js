// Settings for this copy of the app.
// Leave supabaseUrl blank to run in "this device only" mode (good for trying it out).
window.FARM_CONFIG = {
  // From Supabase: Project Settings > API Keys. Both are safe to publish.
  supabaseUrl: "",
  supabaseKey: "",          // the publishable key (or the legacy "anon public" key). NEVER the secret/service_role key.
  // The one shared farm login (created in Supabase > Authentication > Users).
  farmLoginEmail: "",
  dataPath: "data/"
};
