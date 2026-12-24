<?php

namespace Tests;

use Illuminate\Foundation\Testing\TestCase as BaseTestCase;

abstract class TestCase extends BaseTestCase
{
    /** RefreshDatabase wipes the connected database, so never let tests reach a real one. */
    public function createApplication()
    {
        $app      = parent::createApplication();
        $database = $app['config']->get('database.connections.'.$app['config']->get('database.default').'.database');

        // erp_verify_2, erp_verify_3... let parts of the suite run at the same time.
        if (! preg_match('/^erp_verify(_\d+)?$/', (string) $database)) {
            throw new \RuntimeException("Tests must run on erp_verify, not [{$database}]. Run `php artisan config:clear` and check phpunit.xml.");
        }

        return $app;
    }
}
