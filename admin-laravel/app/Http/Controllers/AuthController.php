<?php

namespace App\Http\Controllers;

use App\Services\Api\LasoApiException;
use App\Services\Auth\AdminAuthService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\View\View;

class AuthController extends Controller
{
    public function __construct(private readonly AdminAuthService $auth)
    {
    }

    public function showLogin(): View|RedirectResponse
    {
        if (session('laso_access_token') && session('laso_admin')) {
            return redirect()->route('dashboard');
        }

        return view('auth.login', [
            'lasoTheme' => session('laso_theme', request()->cookie('laso_theme', 'light')),
        ]);
    }

    public function login(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'email' => ['required', 'email'],
            'password' => ['required', 'string', 'min:8'],
            'totpCode' => ['nullable', 'string', 'max:12'],
        ]);

        try {
            $this->auth->login(
                $validated['email'],
                $validated['password'],
                $validated['totpCode'] ?? null,
            );

            return redirect()->intended(route('dashboard'))->with('success', 'Signed in to LaSO Operations Portal.');
        } catch (LasoApiException $e) {
            $requiresMfa = str_contains(strtoupper($e->errorCode . ' ' . $e->getMessage()), 'MFA');

            return back()
                ->withInput($request->only('email'))
                ->with('mfa_required', $requiresMfa)
                ->with('error', $e->getMessage());
        }
    }

    public function logout(): RedirectResponse
    {
        $this->auth->logout();

        return redirect()->route('login')->with('success', 'Signed out cleanly.');
    }

    public function logoutAll(): RedirectResponse
    {
        $this->auth->logoutAll();

        return redirect()->route('login')->with('success', 'Signed out across all administrator sessions.');
    }

    public function requestRecovery(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'recoveryEmail' => ['required', 'email'],
        ]);

        try {
            $res = $this->auth->requestRecovery($validated['recoveryEmail']);
            $msg = is_array($res) && !empty($res['message'])
                ? $res['message']
                : 'Recovery token generated if the administrator account is eligible.';

            return back()
                ->withInput(['recoveryEmail' => $validated['recoveryEmail'], 'confirmEmail' => $validated['recoveryEmail']])
                ->with('recovery_requested', true)
                ->with('success', $msg);
        } catch (LasoApiException $e) {
            return back()->with('recovery_open', true)->with('error', $e->getMessage());
        }
    }

    public function confirmRecovery(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'confirmEmail' => ['required', 'email'],
            'recoveryToken' => ['required', 'string', 'min:6'],
            'newPassword' => ['required', 'string', 'min:12'],
        ]);

        try {
            $this->auth->confirmRecovery(
                $validated['confirmEmail'],
                $validated['recoveryToken'],
                $validated['newPassword'],
            );

            return redirect()->route('login')->with('success', 'Password reset complete. Sign in with your new credentials.');
        } catch (LasoApiException $e) {
            return back()
                ->withInput($request->only('confirmEmail'))
                ->with('recovery_open', true)
                ->with('recovery_requested', true)
                ->with('error', $e->getMessage());
        }
    }
}
