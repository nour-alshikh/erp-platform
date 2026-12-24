<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;

/** Messages, exports and PDFs follow the language of the screen, which sends it with every request. */
class SetLocale
{
    private const LOCALES = ['en', 'ar'];

    public function handle(Request $request, Closure $next)
    {
        app()->setLocale($request->getPreferredLanguage(self::LOCALES));

        return $next($request);
    }
}
