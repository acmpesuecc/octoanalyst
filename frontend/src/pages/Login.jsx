import { Button } from "@/components/ui/button";
import { supabase } from "@/lib/supabase";

export default function Login() {
  const signInWithGoogle = async () => {
    await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: window.location.origin,
      },
    });
  };

  return (
    <div className="h-screen w-screen flex items-center justify-center">
      <div className="p-8 rounded-lg border w-full max-w-sm space-y-4 text-center">
        <h1 className="text-2xl font-bold">Sign in</h1>
        <p className="text-sm text-gray-600">Continue with your Google account</p>
        <Button onClick={signInWithGoogle} className="w-full">Sign in with Google</Button>
      </div>
    </div>
  );
}
