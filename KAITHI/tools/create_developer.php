<?php
// Adds a developer who can open admin.php. Run on the server:
//   php tools/create_developer.php <username>
// It asks for the password (at least 10 characters). Later developers can be added from admin.php.
declare(strict_types=1);
if (PHP_SAPI !== 'cli') {
    exit;
}
require __DIR__ . '/../lib/bootstrap.php';

$name = $argv[1] ?? '';
if ($name === '') {
    fwrite(STDERR, "Usage: php tools/create_developer.php <username>\n");
    exit(1);
}
$password = getenv('KG_DEV_PASSWORD') ?: '';
if ($password === '') {
    echo "Password for $name (min 10 characters): ";
    if (DIRECTORY_SEPARATOR === '/') {
        system('stty -echo');
    }
    $password = trim((string)fgets(STDIN));
    if (DIRECTORY_SEPARATOR === '/') {
        system('stty echo');
    }
    echo "\n";
}
try {
    $id = dev_create($name, $password);
    echo "Developer '$name' created (id $id). Log in at admin.php\n";
} catch (ApiError $e) {
    fwrite(STDERR, $e->getMessage() . "\n");
    exit(1);
}
