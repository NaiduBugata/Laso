<!DOCTYPE html>
<html lang="en" data-theme="{{ $lasoTheme ?? 'light' }}">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="csrf-token" content="{{ csrf_token() }}">
    <title>@yield('title', 'Sign In — LaSO Admin Portal')</title>
    <link rel="icon" type="image/png" href="{{ asset('laso-logo.png') }}">
    <link rel="stylesheet" href="{{ asset('css/laso-admin.css') }}">
</head>
<body>
    <main class="login-page">
        @yield('content')
    </main>
    <script src="{{ asset('js/laso-admin.js') }}"></script>
    @stack('scripts')
</body>
</html>
